// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// storybook shapes, canvas text for the HUD and panels; parallax farm and kitchen backdrops
// scroll with the camera. Text that holds a number is rebuilt only when the number changes, so
// a frame allocates nothing.
import { DOOR_OFFSET, FARMER, FIELD, FLOUR, FONT, GOAL_METERS, METERS_PER_PIXEL, MOVE, PALETTE, STAGES, THEMES, TURKEY_SCREEN_X } from './config.js';
import { KIND_CORN, KIND_FLOUR, KIND_KNIFE, KIND_OVEN, KIND_PUDDLE, KIND_STAIRS, KIND_TABLE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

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
  // Cover-fit: the scale fills the window in BOTH axes, so no letterbox, pillarbox or black
  // edge ever shows; the overflow bleeds past the logical field's top and bottom instead.
  const view = { scale: 1, x: 0, y: 0, overY: 0 };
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
    // Cover: the larger ratio wins, so every edge pixel is game art; the bleed is centred.
    view.scale = Math.max(width / FIELD.width, height / FIELD.height);
    view.overY = Math.max(0, height / view.scale - FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = -view.overY * view.scale / 2;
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

    // A warm afternoon sun in the farmyard, a dim lamp in the kitchen.
    const kitchen = theme.name === 'kitchen';
    if (!kitchen) {
      context.fillStyle = 'rgba(255,240,200,0.85)';
      context.beginPath();
      context.arc(FIELD.width - 180, 120, 64, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = 'rgba(255,157,74,0.25)';
      context.beginPath();
      context.arc(FIELD.width / 2, 90, 90, 0, Math.PI * 2);
      context.fill();
    }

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
        context.lineTo(baseX + 202, groundTop);
        context.closePath();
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
  }

  /** The exit door, standing at the end of the run — the escape is real only once past it. */
  function drawDoor(camera, state) {
    const groundTop = FIELD.groundY - 14;
    const x = state.doorX - camera;
    if (x > FIELD.width + 140 || x + 90 < -140) return;
    const height = 170;
    const top = groundTop - height;
    // Glow of freedom beyond the door frame.
    context.fillStyle = PALETTE.doorGlow;
    context.fillRect(x - 26, top - 8, 142, height + 8);
    context.fillStyle = PALETTE.door;
    context.fillRect(x, top, 90, height);
    context.fillStyle = PALETTE.doorGlow;
    context.fillRect(x + 14, top + 16, 62, height - 16);
    context.fillStyle = PALETTE.door;
    context.fillRect(x + 22, top + 26, 46, height - 26);
    context.fillStyle = PALETTE.feather;
    context.fillRect(x + 62, top + 92, 8, 8);
  }

  /** The turkey: a flat brown body under a fan of three tail colours, running legs, a head and a
   * red wattle. Reads at small sizes: the fan tail, the forward head, the scissoring legs. */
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
    // Eye, so the face reads.
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(cx + 22, base - player.height - 2, 4, 4);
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
    if (x + 90 < -40) return;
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
    } else if (item.kind === KIND_TABLE) {
      // A plank on stool legs: upright it leans, wobbling it rocks, fallen it lies flat.
      const groundTop = FIELD.groundY - 14;
      const fallen = item.phase === 2;
      const wobble = item.phase === 1 ? Math.sin(item.timer * 30) * 0.12 + item.timer * 0.3 : item.phase === 0 ? 0.18 : 0;
      const plankY = fallen ? groundTop - 10 : item.y;
      context.save();
      context.translate(x + item.width / 2, plankY + item.height / 2);
      context.rotate(wobble);
      context.fillStyle = PALETTE.table;
      context.fillRect(-item.width / 2, -item.height / 2, item.width, item.height);
      context.fillStyle = PALETTE.tableLeg;
      context.fillRect(-item.width / 2 + 8, item.height / 2, 10, fallen ? 4 : 70);
      context.fillRect(item.width / 2 - 18, item.height / 2, 10, fallen ? 4 : 70);
      context.restore();
    } else if (item.kind === KIND_STAIRS) {
      // Cabinet stairs: five steps up to the top shelf, each drawn as a board.
      const steps = 5;
      for (let step = 0; step < steps; step += 1) {
        const stepH = item.height / steps;
        const sy = item.y + (steps - 1 - step) * stepH;
        context.fillStyle = PALETTE.stair;
        context.fillRect(x + step * (item.width / steps), sy, item.width - step * (item.width / steps), stepH);
        context.fillStyle = PALETTE.tableLeg;
        context.fillRect(x + step * (item.width / steps), sy, item.width - step * (item.width / steps), 4);
      }
      context.fillStyle = PALETTE.table;
      context.fillRect(x, item.y, item.width, 8);
    } else if (item.kind === KIND_FLOUR) {
      // A flour sack in a basket; after the burst only a puff of dust remains.
      if (item.phase === 0) {
        context.fillStyle = PALETTE.flour;
        context.beginPath();
        context.ellipse(x + item.width / 2, item.y + item.height / 2, item.width / 2, item.height / 2, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.tableLeg;
        context.fillRect(x + 8, item.y + item.height - 8, item.width - 16, 8);
      } else {
        context.fillStyle = 'rgba(255,243,223,0.5)';
        context.beginPath();
        context.arc(x + item.width / 2, item.y + item.height / 2, 26 + item.timer * 60, 0, Math.PI * 2);
        context.fill();
        item.timer += 1 / 60;
      }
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
    drawDoor(camera, state);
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
    context.fillRect(0, 0, FIELD.width, 92);
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 18, 28, PALETTE.text, 'left');
    // Progress to the exit door, a thin rail with the turkey's position on it.
    const railX = FIELD.width / 2 - 150;
    const railWidth = 300;
    context.fillStyle = 'rgba(255,243,223,0.35)';
    context.fillRect(railX, 30, railWidth, 6);
    const progress = Math.min(1, state.distance / state.doorX);
    context.fillStyle = PALETTE.corn;
    context.fillRect(railX, 30, railWidth * progress, 6);
    context.fillStyle = PALETTE.text;
    context.fillRect(railX + railWidth * progress - 3, 26, 6, 14);
    text(`${Math.floor(progress * 100)}% to the door`, FIELD.width / 2, 50, 18, PALETTE.muted, 'center');
    text(STAGES[state.stage].name, 24, 54, 19, PALETTE.feather, 'left');
    // Dash cooldown meter: a short bar under the score, refilling over 3 s.
    const meterX = 24;
    const meterY = 76;
    const meterW = 120;
    const ready = state.turkey.dashCooldown === 0;
    context.fillStyle = PALETTE.meterEmpty;
    context.fillRect(meterX, meterY, meterW, 8);
    context.fillStyle = ready ? PALETTE.meter : PALETTE.muted;
    const fill = ready ? meterW : meterW * (1 - state.turkey.dashCooldown / MOVE.dashCooldown);
    context.fillRect(meterX, meterY, fill, 8);
    text(ready ? 'DASH READY (D)' : 'dash...', meterX + meterW + 10, meterY - 2, 15, ready ? PALETTE.corn : PALETTE.muted, 'left');
    // Kitchen only: a wing icon shows the double jump is available.
    if (state.stage === 1) {
      text(state.turkey.flapsLeft > 0 ? 'WING FLAP READY' : 'wing used', FIELD.width - 24, 62, 15,
        state.turkey.flapsLeft > 0 ? PALETTE.corn : PALETTE.muted, 'right');
    }
    // Feathers as lives, three icons at the right edge.
    for (let index = 0; index < 3; index += 1) {
      context.fillStyle = index < state.turkey.feathers ? PALETTE.feather : PALETTE.featherLost;
      context.beginPath();
      context.ellipse(FIELD.width - 60 - index * 34, 34, 9, 20, 0.5, 0, Math.PI * 2);
      context.fill();
    }
    // Danger flash when the farmer is near.
    if (state.farmer.gap < FARMER.gapCaught + 90) {
      context.fillStyle = PALETTE.danger;
      context.globalAlpha = 0.25 + 0.2 * Math.sin(state.elapsed * 20);
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
    // The flour fog: an opaque wash that fades in the last half second of the blind.
    if (state.turkey.flourFog > 0) {
      const blind = Math.min(1, state.turkey.flourFog / (FLOUR.fogSeconds * 0.5));
      context.fillStyle = PALETTE.flourFog;
      context.globalAlpha = blind;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
  }

  /** The title: no panel — a storybook composition of the title, the turkey and one Play button. */
  function drawTitle(best) {
    context.textBaseline = 'alphabetic';
    const groundTop = FIELD.groundY - 14;
    // Sun and warm wash are already behind; a big dusk sun for the cover.
    context.fillStyle = 'rgba(255,236,190,0.9)';
    context.beginPath();
    context.arc(FIELD.width - 200, 150, 90, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.textAlign = 'center';
    context.shadowColor = 'rgba(74,38,12,0.85)';
    context.shadowBlur = 10;
    context.shadowOffsetX = 4;
    context.shadowOffsetY = 5;
    text('TURKEYSDAY', FIELD.width / 2 - 20, 170, 88, PALETTE.text, 'center');
    text('RUNAWAY', FIELD.width / 2 - 20, 262, 88, PALETTE.corn, 'center');
    context.restore();
    context.shadowColor = 'transparent';
    context.shadowBlur = 0;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = 0;
    text('The farmer wants you on the table. Run.', FIELD.width / 2 - 20, 366, 24, PALETTE.panel, 'center');
    // One Play button.
    const buttonWidth = 240;
    const buttonHeight = 66;
    const bx = FIELD.width / 2 - 20 - buttonWidth / 2;
    const by = 430;
    context.fillStyle = PALETTE.panel;
    context.fillRect(bx, by, buttonWidth, buttonHeight);
    context.fillStyle = PALETTE.corn;
    context.fillRect(bx + 6, by + 6, buttonWidth - 12, buttonHeight - 12);
    text('PLAY', FIELD.width / 2 - 20, by + buttonHeight / 2 + 14, 34, PALETTE.panel, 'center');
    text('Jump: Space or click — Slide: Shift or S', FIELD.width / 2 - 20, by + 110, 21, PALETTE.muted, 'center');
    if (best > 0) text(bestLabel(best), FIELD.width / 2 - 20, by + 146, 20, PALETTE.muted, 'center');
    // The turkey posing right of the title, tail fanned.
    drawTurkey({ x: 900, y: groundTop - 96, width: 150, height: 96, invulnerable: 1 }, 0.4);
  }

  function drawPanel(title, lines, prompt) {
    const height = 150 + lines.length * 34 + 70;
    const width = 640;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(30,16,10,0.92)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.corn;
    context.lineWidth = 3;
    context.strokeRect(x + 6, y + 6, width - 12, height - 12);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 92, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 150 + index * 34, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 23, PALETTE.corn, 'center');
  }

  const PAUSED_LINES = ['The farmer will wait for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    context.textBaseline = 'alphabetic';
    if (screen === SCREEN_TITLE) {
      drawTitle(best);
      return;
    }
    drawHud(state);
    context.textBaseline = 'alphabetic';
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      const caught = !state.won && (state.turkey.feathers === 0 || state.farmer.gap <= FARMER.gapCaught);
      drawPanel(caught ? 'On the Table' : 'Free at Last!', OVER_LINES, caught ? 'Press Space or click to run again' : 'Press Space or click to escape again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
