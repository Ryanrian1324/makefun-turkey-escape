// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// shapes, canvas text for the HUD and panels; parallax farm and kitchen backdrops scroll with
// the camera. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.
import { FARMER, FIELD, FONT, GOAL_METERS, METERS_PER_PIXEL, PALETTE, STAGES, THEMES, TURKEY_SCREEN_X } from './config.js';
import { KIND_CORN, KIND_KNIFE, KIND_OVEN, KIND_PUDDLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 134, line: 34, bottom: 70 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const meterLabel = cachedLabel('m');
  const featherText = cachedLabel('');
  const stageLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(camera, theme, distance) {
    const groundTop = FIELD.groundY - 14;
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, theme.skyTop);
    gradient.addColorStop(1, theme.sky);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // Far hills / cabinets (parallax 0.2).
    context.fillStyle = theme.far;
    for (let index = -1; index < 6; index += 1) {
      const baseX = ((index * 420 - camera * 0.2) % 2520 + 2520) % 2520 - 420;
      context.beginPath();
      context.moveTo(baseX, groundTop);
      context.quadraticCurveTo(baseX + 210, groundTop - 170, baseX + 420, groundTop);
      context.fill();
    }
    // Mid props: barns and roofs in the farmyard, counters and shelf stacks in the kitchen (parallax 0.5).
    const kitchen = theme.name === 'kitchen';
    context.fillStyle = theme.mid;
    for (let index = -1; index < 8; index += 1) {
      const baseX = ((index * 300 - camera * 0.5) % 2400 + 2400) % 2400 - 300;
      const height = kitchen ? 150 + (index % 2) * 70 : 120 + (index % 3) * 40;
      context.fillRect(baseX, groundTop - height, 190, height);
      context.fillStyle = theme.propRoof;
      if (kitchen) {
        // A shelf stack: three boards of jars.
        for (let shelf = 0; shelf < 3; shelf += 1) {
          const sy = groundTop - height + 26 + shelf * 44;
          context.fillRect(baseX + 14, sy, 162, 6);
        }
        context.fillStyle = PALETTE.ovenGlow;
        for (let jar = 0; jar < 5; jar += 1) context.fillRect(baseX + 26 + jar * 30, groundTop - height + 12, 12, 14);
      } else {
        context.beginPath();
        context.moveTo(baseX - 12, groundTop - height);
        context.lineTo(baseX + 95, groundTop - height - 46);
        context.lineTo(baseX + 202, groundTop - height);
        context.fill();
      }
      context.fillStyle = theme.mid;
    }
    // Ground strip with grass boards / tiles.
    context.fillStyle = theme.ground;
    context.fillRect(0, groundTop, FIELD.width, FIELD.height - groundTop);
    context.fillStyle = theme.groundDark;
    const dashOffset = -(camera % 64);
    for (let x = dashOffset; x < FIELD.width; x += 64) context.fillRect(x, groundTop, 32, FIELD.height - groundTop);
    // Stage marker flags on the ground every 300 world pixels.
    context.fillStyle = PALETTE.corn;
    for (let marker = 0; marker <= GOAL_METERS / METERS_PER_PIXEL; marker += 300) {
      const x = marker - camera;
      if (x > -20 && x < FIELD.width + 20) context.fillRect(x, groundTop - 56, 6, 56);
    }
    return distance;
  }

  /** The turkey: a flat brown body under a fan of three tail colours, running legs, a head and a red wattle. */
  function drawTurkey(player, elapsed) {
    const base = player.y + player.height;
    const cx = player.x + player.width / 2;
    for (let index = 0; index < 3; index += 1) {
      context.fillStyle = PALETTE.tail[index];
      context.beginPath();
      context.arc(cx - 14, base - 10, player.width * (0.58 - index * 0.12), Math.PI * 0.9, Math.PI * 1.9);
      context.fill();
    }
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(cx, base - player.height * 0.45, player.width * 0.34, player.height * 0.52, 0, 0, Math.PI * 2);
    context.fill();
    // Head and neck reach forward; a slide lowers the whole body already.
    context.fillStyle = PALETTE.head;
    context.fillRect(cx + 12, base - player.height - 8, 16, 22);
    context.fillStyle = PALETTE.beak;
    context.fillRect(cx + 26, base - player.height + 2, 9, 6);
    context.fillStyle = PALETTE.wattle;
    context.fillRect(cx + 20, base - player.height + 8, 6, 9);
    // Running legs: two strokes that scissor with the elapsed clock.
    context.strokeStyle = PALETTE.leg;
    context.lineWidth = 5;
    const swing = Math.sin(elapsed * 18) * 10;
    context.beginPath();
    context.moveTo(cx - 6, base - 12);
    context.lineTo(cx - 6 + swing, base);
    context.moveTo(cx + 8, base - 12);
    context.lineTo(cx + 8 - swing, base);
    context.stroke();
  }

  /** The farmer, drawn `gap` pixels behind the turkey, pitchfork up when he is close. */
  function drawFarmer(farmer) {
    const groundTop = FIELD.groundY - 14;
    const x = TURKEY_SCREEN_X - farmer.gap;
    const reach = farmer.gap < FARMER.gapCaught + 90;
    const bodyTop = groundTop - 86;
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(x, bodyTop + 26, 44, 60);
    context.fillStyle = PALETTE.farmerCoat;
    context.fillRect(x - 4, bodyTop + 14, 52, 40);
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(x + 22, bodyTop + 8, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.fillRect(x + 4, bodyTop - 6, 36, 8);
    context.fillRect(x + 12, bodyTop - 22, 20, 18);
    // The pitchfork, jabbed forward when he nearly has the turkey.
    context.strokeStyle = PALETTE.pitchfork;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x + 40, bodyTop + 60);
    context.lineTo(x + 74, bodyTop + (reach ? 8 : 26));
    context.stroke();
    context.beginPath();
    context.moveTo(x + 66, bodyTop + (reach ? -6 : 12));
    context.lineTo(x + 82, bodyTop + (reach ? -6 : 12));
    context.stroke();
  }

  function drawItem(item, camera) {
    const x = item.x - camera;
    if (x > FIELD.width + 120 || x + item.width < -120) return;
    if (item.kind === KIND_OVEN) {
      const groundTop = FIELD.groundY - 14;
      const bottom = groundTop;
      context.fillStyle = PALETTE.oven;
      context.fillRect(x, bottom - item.height, item.width, item.height);
      context.fillStyle = PALETTE.ovenDoor;
      context.fillRect(x + 8, bottom - item.height + 10, item.width - 16, item.height - 26);
      context.fillStyle = PALETTE.ovenGlow;
      context.fillRect(x + 14, bottom - 14, item.width - 28, 6);
      context.fillStyle = PALETTE.knifeHandle;
      context.fillRect(x + item.width / 2 - 16, bottom - item.height + 14, 32, 6);
    } else if (item.kind === KIND_KNIFE) {
      context.strokeStyle = PALETTE.muted;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + item.width / 2, 0);
      context.lineTo(x + item.width / 2, item.y);
      context.stroke();
      context.fillStyle = PALETTE.knifeHandle;
      context.fillRect(x + item.width / 2 - 5, item.y, 10, item.height * 0.3);
      context.fillStyle = PALETTE.knife;
      context.beginPath();
      context.moveTo(x + 2, item.y + item.height * 0.3);
      context.lineTo(x + item.width - 2, item.y + item.height * 0.3);
      context.lineTo(x + item.width / 2, item.y + item.height);
      context.closePath();
      context.fill();
    } else if (item.kind === KIND_PUDDLE) {
      context.fillStyle = PALETTE.gravy;
      context.beginPath();
      context.ellipse(x + item.width / 2, item.y + item.height / 2 + 8, item.width / 2, item.height / 2 + 4, 0, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = PALETTE.corn;
      context.beginPath();
      context.ellipse(x + item.width / 2, item.y + item.height / 2, item.width / 2.4, item.height / 2, 0.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawField(state) {
    const theme = THEMES[state.stage];
    const camera = state.distance - TURKEY_SCREEN_X;
    drawBackdrop(camera, theme, state.metersRun);
    const items = state.items;
    for (let index = 0; index < items.length; index += 1) {
      if (items[index].active) drawItem(items[index], camera);
    }
    drawFarmer(state.farmer);
    const player = state.player ?? state.turkey;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) drawTurkey(player, state.elapsed);
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(22,12,8,0.55)';
    context.fillRect(0, 0, FIELD.width, 88);
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 20, 28, PALETTE.text, 'left');
    text(meterLabel(Math.floor(state.metersRun)), FIELD.width / 2, 20, 28, PALETTE.text, 'center');
    text(STAGES[state.stage].name, FIELD.width / 2, 56, 19, PALETTE.feather, 'center');
    // Feathers as lives, drawn from the right edge.
    const featherY = 26;
    for (let index = 0; index < 3; index += 1) {
      context.fillStyle = index < state.turkey.feathers ? PALETTE.feather : PALETTE.featherLost;
      context.beginPath();
      context.ellipse(FIELD.width - 60 - index * 34, featherY, 9, 20, 0.5, 0, Math.PI * 2);
      context.fill();
    }
    // Danger flash when the farmer is near.
    if (state.farmer.gap < FARMER.gapCaught + 90) {
      context.fillStyle = PALETTE.danger;
      context.globalAlpha = 0.25 + 0.2 * Math.sin(state.elapsed * 20);
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(30,16,10,0.92)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.corn;
    context.lineWidth = 3;
    context.strokeRect(x + 6, y + 6, PANEL.width - 12, height - 12);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 23, PALETTE.corn, 'center');
  }

  const TITLE_LINES = ['The farmer wants you on the table.', 'Jump with Space or click. Slide with Shift or S.', ''];
  const PAUSED_LINES = ['The farmer will wait for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[2] = bestLabel(best);
      drawPanel('Turkeysday Runaway', TITLE_LINES, 'Press Space or click to run');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      const caught = state.turkey.feathers === 0 || state.farmer.gap <= FARMER.gapCaught;
      drawPanel(caught ? 'On the Table' : 'Free at Last!', OVER_LINES, 'Press Space or click to run again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
