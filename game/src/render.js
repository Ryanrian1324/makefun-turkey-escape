// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat
// storybook shapes, canvas text for the HUD and panels; parallax farm and kitchen backdrops
// scroll with the camera. Text that holds a number is rebuilt only when the number changes, so
// a frame allocates nothing.
import { DOOR_OFFSET, FARMER, FIELD, FONT, GOAL_METERS, METERS_PER_PIXEL, PALETTE, STAGES, THEMES, TURKEY_SCREEN_X } from './config.js';
import { KIND_CORN, KIND_FLOUR, KIND_KNIFE, KIND_OVEN, KIND_POT, KIND_PUDDLE, KIND_ROLLER, KIND_STAIRS, KIND_TABLE } from './world.js';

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
    // Golden-evening-to-teal gradient: three stops so the horizon eases into cool teal.
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, theme.skyTop);
    gradient.addColorStop(0.55, theme.sky);
    gradient.addColorStop(1, theme.skyLow ?? theme.sky);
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

    const groundTop = FIELD.groundY - 14;
    // Distant tree silhouettes (deepest layer, behind the hills), staggered and wrapped.
    context.fillStyle = theme.skyLow ?? theme.sky;
    for (let index = -1; index < 10; index += 1) {
      const tx = ((index * 260 - camera * 0.12) % 2600 + 2600) % 2600 - 260;
      const th = 90 + ((index * 37) % 50);
      context.beginPath();
      context.ellipse(tx, groundTop - th * 0.72, th * 0.3, th * 0.62, 0, 0, Math.PI * 2);
      context.fill();
      context.fillRect(tx - 5, groundTop - th * 0.3, 10, th * 0.3);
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
    // The seamless infinite ground, layered by theme: the farmyard stacks grass over a strip of
    // turned soil scattered with pebbles and stones; the kitchen lays wide glazed tiles with a
    // soft reflective sheen. One continuous strip the full field width — no tile edges, no seam.
    context.fillStyle = theme.ground;
    context.fillRect(0, groundTop, FIELD.width, FIELD.height - groundTop);
    // The turned-earth / darker-tile band beneath the top layer.
    context.fillStyle = theme.soil ?? theme.groundDark;
    context.fillRect(0, groundTop + 34, FIELD.width, FIELD.height - groundTop - 34);
    if (!kitchen) {
      // Furrow lines in the soil, wrapped by modulo so no seam exists.
      context.strokeStyle = theme.soilDark ?? theme.groundDark;
      context.lineWidth = 3;
      const furrowSpacing = 110;
      const furrowOffset = -(((camera * 1) % furrowSpacing + furrowSpacing) % furrowSpacing);
      for (let px = furrowOffset - furrowSpacing; px < FIELD.width + furrowSpacing; px += furrowSpacing) {
        context.beginPath();
        context.moveTo(px + 20, groundTop + 46);
        context.lineTo(px + 62, groundTop + 96);
        context.stroke();
      }
      // Stones in the turned earth.
      context.fillStyle = theme.panel;
      const stoneSpacing = 170;
      const stoneOffset = -(((camera * 1) % stoneSpacing + stoneSpacing) % stoneSpacing);
      for (let px = stoneOffset - stoneSpacing; px < FIELD.width + stoneSpacing; px += stoneSpacing) {
        context.beginPath();
        context.ellipse(px + 60, groundTop + 62, 10, 6, 0.2, 0, Math.PI * 2);
        context.fill();
        context.beginPath();
        context.ellipse(px + 118, groundTop + 92, 7, 5, -0.3, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      // Glazed tile joints and a sweeping reflective sheen that slides with the camera.
      context.strokeStyle = theme.groundDark;
      context.lineWidth = 2;
      const tileSpacing = 96;
      const tileOffset = -(((camera * 1) % tileSpacing + tileSpacing) % tileSpacing);
      for (let px = tileOffset - tileSpacing; px < FIELD.width + tileSpacing; px += tileSpacing) {
        context.beginPath();
        context.moveTo(px, groundTop);
        context.lineTo(px, FIELD.height);
        context.stroke();
        context.beginPath();
        context.moveTo(0, groundTop + 38);
        context.lineTo(FIELD.width, groundTop + 38);
        context.stroke();
        context.beginPath();
        context.moveTo(0, groundTop + 106);
        context.lineTo(FIELD.width, groundTop + 106);
        context.stroke();
      }
      context.fillStyle = theme.tileShine ?? 'rgba(255,255,255,0.06)';
      for (let band = 0; band < 2; band += 1) {
        const shineX = (((0 - camera * 0.35 + band * 700) % 1600) + 1600) % 1600 - 320;
        context.beginPath();
        context.moveTo(shineX, groundTop);
        context.lineTo(shineX + 140, groundTop);
        context.lineTo(shineX + 40, FIELD.height);
        context.lineTo(shineX - 100, FIELD.height);
        context.closePath();
        context.fill();
      }
    }
    // Grass tufts / tile glint specks along the very top of the ground line.
    context.fillStyle = theme.groundDark;
    const patchSpacing = 96;
    const patchOffset = -(((camera * 1) % patchSpacing + patchSpacing) % patchSpacing);
    for (let px = patchOffset - patchSpacing; px < FIELD.width + patchSpacing; px += patchSpacing) {
      context.beginPath();
      context.ellipse(px + 48, groundTop + 5, 34, 5, 0, 0, Math.PI * 2);
      context.fill();
    }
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

  /** The turkey: a big five-feather fan tail that spreads wider in the air, a body that
   * squashes into the slide, blinking eyes, tucked legs when airborne — all of it readable
   * even at thumbnail size. */
  function drawTurkey(player, elapsed) {
    const base = player.y + player.height;
    const cx = player.x + player.width / 2;
    const airborne = player.onGround === false;
    const sliding = player.height <= 30;
    const spread = airborne ? 1.25 : 1.0;
    // The fan: two layered rows — a dark back row and a brighter front row — so the tail
    // reads as layered plumes; wider apart when airborne.
    for (let row = 0; row < 2; row += 1) {
      for (let feather = 0; feather < 5; feather += 1) {
        const angle = (-1.5 + feather * 0.38) * spread;
        context.save();
        context.translate(cx - 12, base - 12);
        context.rotate(angle);
        const rowShade = row === 0 ? PALETTE.tailDark[feather % PALETTE.tailDark.length]
          : PALETTE.tail[feather % PALETTE.tail.length];
        context.fillStyle = rowShade;
        context.beginPath();
        context.ellipse(-player.width * (0.3 + row * 0.12), 0,
          player.width * 0.34, 8 - row * 1.5, 0, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
    }
    context.fillStyle = PALETTE.turkey;
    context.beginPath();
    context.ellipse(cx, base - player.height * 0.45, player.width * 0.34, player.height * 0.52, 0, 0, Math.PI * 2);
    context.fill();
    // The wing flicks up in the air (the second-flap pose).
    context.fillStyle = '#a2653a';
    context.beginPath();
    context.ellipse(cx - 2, base - player.height * 0.62, player.width * 0.2, player.height * 0.16,
      airborne ? -0.9 : -0.2, 0, Math.PI * 2);
    context.fill();
    // Head and neck reach forward; a slide lowers the whole body already.
    context.fillStyle = PALETTE.head;
    context.fillRect(cx + 12, base - player.height - 8, 16, 22);
    // Eyes: they blink on a steady beat, a quick shut every ~3 seconds.
    const blink = (elapsed % 3.1) < 0.12;
    context.fillStyle = PALETTE.backdrop;
    if (blink) context.fillRect(cx + 20, base - player.height + 1, 7, 2);
    else {
      context.beginPath();
      context.arc(cx + 23, base - player.height - 2, 2.6, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.beak;
    context.fillRect(cx + 26, base - player.height + 2, 9, 6);
    context.fillStyle = PALETTE.wattle;
    context.fillRect(cx + 20, base - player.height + 8, 6, 9);
    // Legs: scissoring when running, tucked when airborne, stretched flat in a slide.
    context.strokeStyle = PALETTE.leg;
    context.lineWidth = 5;
    if (sliding) {
      context.beginPath();
      context.moveTo(cx - 8, base - 4);
      context.lineTo(cx + 14, base - 4);
      context.stroke();
    } else if (airborne) {
      context.beginPath();
      context.moveTo(cx - 6, base - 14);
      context.lineTo(cx - 16, base - 4);
      context.stroke();
    } else {
      const swing = Math.sin(elapsed * 18) * 10;
      context.beginPath();
      context.moveTo(cx - 6, base - 12);
      context.lineTo(cx - 6 + swing, base);
      context.moveTo(cx + 8, base - 12);
      context.lineTo(cx + 8 - swing, base);
      context.stroke();
    }
  }

  /** The farmer, drawn `gap` pixels behind the turkey: proper proportions (legs, torso, arms),
   * a running pose with scissoring legs and pumping arms, a face, and a straw hat with a brim.
   * The pitchfork is jabbed forward when he nearly has the turkey. */
  function drawFarmer(farmer, elapsed) {
    const groundTop = FIELD.groundY - 14;
    const x = TURKEY_SCREEN_X - farmer.gap;
    if (x + 90 < -40) return;
    const reach = farmer.gap < FARMER.gapCaught + 90;
    const clock = elapsed ?? 0;
    const lean = reach ? 0.12 : 0.06; // running lean, deeper when he lunges
    const hipY = groundTop - 48;
    const shoulderY = hipY - 44;
    const headY = shoulderY - 26;
    const cx = x + 22;
    const swing = Math.sin(clock * 16) * 9;
    const bob = Math.abs(Math.sin(clock * 16)) * 3;
    context.save();
    context.translate(cx, hipY - bob);
    context.rotate(lean);
    context.translate(-cx, -(hipY - bob));
    // Legs: two trousers scissoring from the hip, boots at the ends.
    context.strokeStyle = PALETTE.farmerPants;
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(cx - 2, hipY);
    context.lineTo(cx - 8 + swing, groundTop - 10);
    context.moveTo(cx + 4, hipY);
    context.lineTo(cx + 8 - swing, groundTop - 10);
    context.stroke();
    context.fillStyle = PALETTE.pitchfork;
    context.fillRect(cx - 14 + swing, groundTop - 10, 14, 7);
    context.fillRect(cx + 1 - swing, groundTop - 10, 14, 7);
    // Torso: denim overalls over a shirt, a chest bib and two straps.
    context.fillStyle = PALETTE.farmerCoat;
    context.fillRect(cx - 13, shoulderY - 4, 26, hipY - shoulderY + 12);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(cx - 10, shoulderY + 12, 20, hipY - shoulderY + 2);
    context.fillRect(cx - 9, shoulderY - 2, 4, 16);
    context.fillRect(cx + 5, shoulderY - 2, 4, 16);
    // Arms pumping opposite to the legs; the front hand rides near the chest.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(cx - 6, shoulderY + 2);
    context.lineTo(cx - 12 + swing, shoulderY + 16);
    context.moveTo(cx + 8, shoulderY + 2);
    context.lineTo(cx + 14 - swing, shoulderY + 16);
    context.stroke();
    // Head with a simple face: skin, ear, eyes, nose, a stubble jaw and a mouth.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(cx + 3, headY, 12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.backdrop;
    context.beginPath();
    context.arc(cx + 8, headY - 3, 1.7, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(cx + 1, headY - 3, 1.7, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(cx + 13, headY, 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.fillRect(cx + 6, headY + 5, 6, 2);
    // Straw hat: a wide brim over a domed crown with a band.
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(cx + 3, headY - 8, 19, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(cx + 3, headY - 9, 11, Math.PI, 0);
    context.fill();
    context.fillStyle = PALETTE.farmerBand;
    context.fillRect(cx - 8, headY - 13, 22, 4);
    context.restore();
    // The pitchfork: a long shaft held in the leading hand, three tines jabbed forward.
    context.strokeStyle = PALETTE.pitchfork;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x + 40, hipY + 4);
    context.lineTo(x + 74, hipY + (reach ? -36 : -20));
    context.stroke();
    const tineY = hipY + (reach ? -36 : -20);
    for (let tine = -1; tine <= 1; tine += 1) {
      context.beginPath();
      context.moveTo(x + 74, tineY + tine * 6);
      context.lineTo(x + 86, tineY + tine * 6);
      context.stroke();
    }
  }

  function drawItem(item, camera, elapsed, stateClock) {
    const state_clock = stateClock;
    const x = item.x - camera;
    if (x > FIELD.width + 120 || x + item.width < -120) return;
    if (item.kind === KIND_OVEN) {
      // A real stove, not a box: iron body with a lighter top face and a shaded right edge,
      // two stubby legs, a glass door with a pulsing fire inside, a chrome handle, two knobs,
      // and steam curling from the vents on top. The fire's pulse is a sine of the clock, so
      // the glow breathes and the whole kitchen reads as warm.
      const groundTop = FIELD.groundY - 14;
      const bottom = groundTop;
      const top = bottom - item.height;
      const pulse = 0.62 + 0.38 * Math.sin(elapsed * 5.2 + item.x * 0.03);
      context.fillStyle = PALETTE.oven;
      context.fillRect(x, top, item.width, item.height);
      context.fillStyle = '#4a4a54';
      context.fillRect(x, top, item.width, item.height * 0.1);
      context.fillStyle = '#26262e';
      context.fillRect(x + item.width * 0.92, top, item.width * 0.08, item.height);
      context.fillRect(x + item.width * 0.06, bottom, item.width * 0.1, 10);
      context.fillRect(x + item.width * 0.84, bottom, item.width * 0.1, 10);
      // Glass door.
      const doorX = x + item.width * 0.16;
      const doorY = top + item.height * 0.34;
      const doorW = item.width * 0.68;
      const doorH = item.height * 0.44;
      context.fillStyle = PALETTE.ovenDoor;
      context.fillRect(doorX, doorY, doorW, doorH);
      const fire = context.createRadialGradient(
        doorX + doorW / 2, doorY + doorH * 0.72, doorW * 0.04,
        doorX + doorW / 2, doorY + doorH * 0.72, doorW * 0.62);
      fire.addColorStop(0, PALETTE.ovenGlow);
      fire.addColorStop(1, 'rgba(255,120,40,0)');
      context.globalAlpha = pulse;
      context.fillStyle = fire;
      context.fillRect(doorX, doorY, doorW, doorH);
      // Three flame tongues, wobbling on their own phase.
      context.fillStyle = '#ffb054';
      for (let flame = 0; flame < 3; flame += 1) {
        const fx = doorX + doorW * (0.26 + flame * 0.24);
        const fh = doorH * (0.28 + 0.22 * Math.sin(elapsed * 7 + flame * 2.1)) * pulse;
        context.beginPath();
        context.moveTo(fx - doorW * 0.06, doorY + doorH * 0.9);
        context.quadraticCurveTo(fx, doorY + doorH * 0.9 - fh * 2, fx + doorW * 0.06, doorY + doorH * 0.9);
        context.fill();
      }
      context.globalAlpha = 1;
      context.strokeStyle = '#5a5a66';
      context.lineWidth = 2;
      context.strokeRect(doorX, doorY, doorW, doorH);
      // Chrome handle across the door's top.
      context.fillStyle = PALETTE.knife;
      context.fillRect(doorX + doorW * 0.1, doorY - 8, doorW * 0.8, 5);
      // Two knobs on the front face above the door.
      for (let knob = 0; knob < 2; knob += 1) {
        context.fillStyle = PALETTE.knife;
        context.beginPath();
        context.arc(x + item.width * (0.22 + knob * 0.13), top + item.height * 0.18, 4, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#26262e';
        context.fillRect(x + item.width * (0.22 + knob * 0.13), top + item.height * 0.18, 2, 6);
      }
      // Steam from the vents: wispy rising curls over the stovetop, drifting with the clock.
      context.strokeStyle = 'rgba(255,255,255,0.28)';
      context.lineWidth = 2;
      for (let vent = 0; vent < 2; vent += 1) {
        const vx = x + item.width * (0.34 + vent * 0.3);
        const rise = ((elapsed * 34 + vent * 22 + item.x) % 52);
        context.beginPath();
        context.moveTo(vx, top);
        context.quadraticCurveTo(vx + 7, top - rise * 0.5, vx - 5, top - rise);
        context.stroke();
        // A second faint wisp beside each vent, offset in phase.
        context.globalAlpha = 0.6;
        context.beginPath();
        context.moveTo(vx + 6, top);
        context.quadraticCurveTo(vx + 12, top - rise * 0.4, vx + 2, top - rise * 0.8);
        context.stroke();
        context.globalAlpha = 1;
      }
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
    } else if (item.kind === KIND_TABLE) {
      // A toppled dining table: wood plank on splayed legs; it rocks while its wobble runs.
      const groundTop = FIELD.groundY - 14;
      context.save();
      if (item.wobbling > 0) {
        const rock = Math.sin(state_clock * 14) * 0.04 * (item.wobbling / 0.9);
        context.translate(x + item.width / 2, groundTop);
        context.rotate(rock);
        context.translate(-(x + item.width / 2), -groundTop);
      }
      context.fillStyle = PALETTE.woodDark;
      context.fillRect(x + item.width * 0.12, item.y + item.height * 0.5, item.width * 0.1, item.height * 0.5);
      context.fillRect(x + item.width * 0.78, item.y + item.height * 0.5, item.width * 0.1, item.height * 0.5);
      context.fillStyle = PALETTE.wood;
      context.fillRect(x, item.y, item.width, item.height * 0.28);
      context.fillStyle = '#b57c46';
      context.fillRect(x, item.y, item.width, item.height * 0.1);
      context.restore();
    } else if (item.kind === KIND_ROLLER) {
      // A rolling pin rolling toward the runner; the grain lines turn with its x.
      context.fillStyle = PALETTE.wood;
      context.fillRect(x + item.width * 0.12, item.y, item.width * 0.76, item.height);
      context.fillStyle = '#b57c46';
      context.fillRect(x + item.width * 0.12, item.y, item.width * 0.76, item.height * 0.3);
      context.fillStyle = PALETTE.woodDark;
      context.fillRect(x, item.y + item.height * 0.25, item.width * 0.14, item.height * 0.5);
      context.fillRect(x + item.width * 0.86, item.y + item.height * 0.25, item.width * 0.14, item.height * 0.5);
      context.strokeStyle = 'rgba(0,0,0,0.3)';
      const spin = ((item.x % 20) + 20) % 20 / 20;
      for (let grain = 0; grain < 3; grain += 1) {
        const gx = x + item.width * (0.2 + grain * 0.24 + spin * 0.1);
        context.beginPath();
        context.moveTo(gx, item.y + item.height * 0.15);
        context.lineTo(gx, item.y + item.height * 0.9);
        context.stroke();
      }
    } else if (item.kind === KIND_POT) {
      // A hanging pot on its hook; item.y already carries the swing's dip.
      context.strokeStyle = PALETTE.pitchfork;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(x + item.width / 2, 0);
      context.lineTo(x + item.width / 2, item.y);
      context.stroke();
      context.fillStyle = PALETTE.ovenDoor;
      context.beginPath();
      context.ellipse(x + item.width / 2, item.y + item.height * 0.6, item.width * 0.62, item.height * 0.5, 0, 0, Math.PI);
      context.fill();
      context.fillStyle = PALETTE.oven;
      context.fillRect(x - item.width * 0.12, item.y + item.height * 0.6, item.width * 1.24, item.height * 0.3);
      // Steam curling up from the simmering pot.
      context.strokeStyle = 'rgba(255,255,255,0.3)';
      context.lineWidth = 2;
      for (let curl = 0; curl < 2; curl += 1) {
        const sx = x + item.width * (0.35 + curl * 0.35);
        const rise = ((elapsed * 30 + curl * 30 + item.phase * 40) % 46);
        context.beginPath();
        context.moveTo(sx, item.y + item.height * 0.3);
        context.quadraticCurveTo(sx + 6, item.y + item.height * 0.3 - rise * 0.5, sx - 4, item.y + item.height * 0.3 - rise);
        context.stroke();
      }
    } else if (item.kind === KIND_FLOUR) {
      // A woven basket heaped with flour; bursting it fills the screen with fog.
      context.fillStyle = PALETTE.woodDark;
      context.beginPath();
      context.moveTo(x, item.y + item.height * 0.3);
      context.lineTo(x + item.width, item.y + item.height * 0.3);
      context.lineTo(x + item.width * 0.85, item.y + item.height);
      context.lineTo(x + item.width * 0.15, item.y + item.height);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.flour;
      context.beginPath();
      context.ellipse(x + item.width / 2, item.y + item.height * 0.28, item.width * 0.42, item.height * 0.2, 0, 0, Math.PI * 2);
      context.fill();
    } else if (item.kind === KIND_STAIRS) {
      // Cabinet stairs: steps up to a plank run, then down the other side.
      const groundTop = FIELD.groundY - 14;
      const stepW = item.width / 8;
      const stepH = item.height / 4;
      context.fillStyle = PALETTE.wood;
      for (let step = 0; step < 4; step += 1) {
        context.fillRect(x + step * stepW, groundTop - (step + 1) * stepH, stepW, (step + 1) * stepH);
        context.fillRect(x + (7 - step) * stepW, groundTop - (step + 1) * stepH, stepW, (step + 1) * stepH);
      }
      context.fillStyle = '#b57c46';
      context.fillRect(x, groundTop - stepH * 0.3, item.width, stepH * 0.3);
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
      if (items[index].active) drawItem(items[index], camera, state.elapsed, state.elapsed);
    }
    drawFarmer(state.farmer, state.elapsed);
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
    // Flour fog: while state.fog > 0, soft drifting flour clouds blur the run; they thin as
    // they clear — a field of translucent puffs, not a hard rectangle wash.
    if (state.fog > 0) {
      const strength = Math.min(1, state.fog / 2);
      for (let puff = 0; puff < 26; puff += 1) {
        const seed = puff * 97.13;
        const px = ((seed * 13.7 + camera * 0.8 + state.elapsed * 60) % (FIELD.width + 240)) - 120;
        const py = 90 + ((seed * 29.1) % (FIELD.height - 200)) + Math.sin(state.elapsed * 1.4 + puff) * 24;
        const pr = 55 + ((seed * 7.3) % 60);
        const g = context.createRadialGradient(px, py, pr * 0.2, px, py, pr);
        g.addColorStop(0, `rgba(242,237,226,${0.5 * strength})`);
        g.addColorStop(1, 'rgba(242,237,226,0)');
        context.fillStyle = g;
        context.beginPath();
        context.arc(px, py, pr, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The dash gauge: a small bar under the feathers; bright when the sprint is ready.
    const dashReady = state.turkey.dashCooldown === 0;
    context.fillStyle = dashReady ? PALETTE.corn : PALETTE.featherLost;
    context.fillRect(FIELD.width - 96, 58, 64, 8);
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
