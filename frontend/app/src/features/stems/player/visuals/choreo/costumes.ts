import type { Dancer } from './motion';
import type { Levels } from './score';
import { mesh, type Mesh } from './mesh';
import { add, basis, lerp, offset, sub, times, unit } from './space';
import { skins, type SkinId } from './skins';

const ink = 0x13142b, midnight = 0x252546, rubber = 0x373657, white = 0xfff8e6, glass = 0x09192e;
const paints = Object.fromEntries(skins.map(skin => [skin.id, skin.colors.map(hex => parseInt(hex.slice(1), 16))]));

// Use the costume geometry for the picker too, so its portrait always
// matches what the user will see on stage.
export function drawPortrait(canvas: HTMLCanvasElement, skin: SkinId) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width, h = canvas.height;
  const model = mesh(([x, y, z]) => [w * (.5 + x), h * (.57 - y), 3 - z], w, h);
  helmet(model, { head: [0, 0, 0], gaze: basis(.32, .08, -.065) }, skin, .68, true);
  ctx.clearRect(0, 0, w, h);
  model.draw(ctx);
}

function helmet(m: Mesh, d: Pick<Dancer, 'head' | 'gaze'>, skin: SkinId, vocals: number, detail: boolean) {
  const [primary, secondary, light] = paints[skin];
  const { gaze: axes, head } = d;
  const at = (x: number, y: number, z: number) => offset(head, axes, x, y, z);
  const eye = .046 + vocals * .052;
  if (skin === 'midnight') {
    // A bat mask with a widow's peak, swept ears and two little fangs.
    m.shell(head, axes, [
      [-.31,.13,.17,ink],[-.23,.238,.265,0x4f355d],[-.104,.32,.341,secondary],
      [.14,.344,.317,0x302643],[.255,.293,.261,secondary],[.355,.129,.13,0x493651],
    ], 10);
    m.segment(at(0,.249,.174),at(0,.05,.365),[[0,.128,secondary],[.92,.023,ink]],4);
    for (const side of [-1,1]) {
      const ear = at(side * .404,.52,-.126);
      m.segment(at(side * .214,.098,-.066),ear,[[0,.181,secondary],[.4,.147,0x392343],[1,.01,ink]],5);
      m.segment(at(side * .24,.153,.096),at(side * .387,.484,-.096),[[0,.08,primary],[1,.004,0x9d193d]],4);
      const eyeStart = at(side * .048,-.047,.338), eyeEnd = at(side * .234,.042,.253);
      m.segment(eyeStart,eyeEnd,[[0,.014,light],[.43,eye * .69,light],[1,.012,light]],5);
      m.segment(at(side * .092,-.179,.304),at(side * .084,-.32,.272),[[0,.041,white],[1,.004,white]],4);
      m.band(at(0,-.163,.32),at(side * .156,-.13,.288),.017,primary);
    }
  } else if (skin === 'ny26') {
    // Orange ball shell with a terry headband, channels and a wraparound visor.
    m.shell(head, axes, [
      [-.326,.16,.171,light],[-.263,.255,.251,light],[-.168,.338,.342,light],
      [.07,.369,.364,glass],[.093,.382,.367,secondary],[.168,.361,.347,primary],
      [.194,.333,.309,secondary],[.307,.235,.217,light],[.376,.075,.077,light],
    ], 12);
    m.box(at(0,.13,.352),axes,.064,.037,.012,light);
    for (const side of [-1,1]) {
      m.box(at(side * .118,-.043,.348),axes,.041,eye,.013,white);
      m.band(at(side * .336,-.033,0),at(side * .38,-.033,0),.099,secondary);
      m.band(at(side * .379,-.033,0),at(side * .393,-.033,0),.07,light);
      for (const angle of [0,.98,-.98]) {
        const x = Math.sin(angle), z = side * Math.cos(angle);
        m.band(at(x * .325,.197,z * .302),at(x * .23,.308,z * .214),.012,ink);
        m.band(at(x * .23,.308,z * .214),at(0,.378,0),.012,ink);
      }
    }
    m.box(at(0,-.237,.288),axes,.075,.017,.012,ink);
  } else if (skin === 'echo') {
    // A chamfered speaker case and a live nine-band display.
    m.box(head, axes, .335, .29, .257, primary);
    m.box(at(0, 0, .246), axes, .307, .246, .042, secondary);
    m.box(at(0, 0, .285), axes, .278, .197, .012, glass);
    for (let i = -4; i <= 4; i++) {
      const size = .025 + eye * (.5 + .71 * Math.cos(i * 1.72 + vocals * 4));
      m.box(at(i * .057, .01, .3), axes, .017, size, .009, Math.abs(i) === 4 ? primary : light);
    }
    m.band(at(.18, .25, -.12), at(.27, .51, -.16), .019, ink);
    m.box(at(.27, .51, -.16), axes, .043, .043, .043, light);
  } else if (skin === 'blaze') {
    m.shell(head, axes, [
      [-.33,.19,.21,ink], [-.25,.29,.31,primary], [-.135,.33,.364,secondary],
      [.115,.357,.375,glass], [.17,.347,.35,secondary], [.291,.258,.272,primary], [.334,.13,.165,white],
    ], 12);
    m.box(at(0,.007,.357), axes, .24,.032 + eye * .25,.015,light);
    m.box(at(0,-.218,.299), axes, .106,.034,.021,ink);
    m.box(at(0,.191,.329), axes, .05,.046,.009,secondary);
    m.box(at(0,.335,0), axes, .053,.018,.16,secondary);
    for (const side of [-1, 1]) {
      m.band(at(side * .311,0,0), at(side * .373,0,0),.122, secondary);
      m.band(at(side * .37,0,0), at(side * .384,0,0),.07, midnight);
    }
  } else {
    const nova = skin === 'nova';
    const shell = nova ? secondary : primary;
    m.shell(head, axes, [
      [-.32,.16,.17,ink], [-.228,.258,.24,midnight], [.068,.322,.304,shell],
      [.217,.293,.252,shell], [.318,.164,.17,shell],
    ], 10);
    m.shell(at(0,-.022,.144),axes,[
      [-.225,.16,.131,glass],[-.146,.269,.165,glass],[.119,.283,.19,glass],[.175,.184,.15,midnight],
    ],10);
    for (const side of [-1, 1]) {
      m.box(at(side * .118,-.02,.319), axes, .032,eye,.018,light);
      if (!nova) {
        // Paired triangular ears and swept-back locks.
        m.segment(at(side * .207,.18,0), at(side * .335,.53,-.084), [
          [0,.164,secondary],[.44,.095,primary],[.99,.008,light],
        ], 4);
        m.segment(at(side * .25,.03,-.138), at(side * .5,-.62,-.39), [
          [0,.099,primary],[.22,.158,primary],[.68,.124,secondary],[1,.019,primary],
        ]);
      }
    }
    if (nova) {
      m.shell(at(0,.11,0), axes, [
        [0,.348,.329,ink],[.052,.353,.349,primary],[.172,.306,.306,primary],[.25,.154,.17,primary],
      ],10);
      m.shell(at(0,.123,.317), axes, [[0,.328,.196,secondary],[.024,.328,.196,primary]],10);
      m.box(at(0,.243,.309), axes, .069,.054,.014,secondary);
      m.box(at(0,.243,.326), axes, .035,.02,.01,white);
    }
  }
  if (skin === 'nova' || skin === 'echo') {
    for (const side of [-1,1]) {
      m.band(at(side * .267,0,0), at(side * .402,0,0),.154,ink);
      m.band(at(side * .4,0,0), at(side * .445,0,0),.125,skin === 'echo' ? light : primary);
      if (detail) m.band(at(side * .443,0,0), at(side * .454,0,0),.074,secondary);
    }
  }
}

function jersey(m: Mesh, d: Dancer, detail: boolean) {
  const [cream, blue, orange] = paints.ny26;
  const { pelvis, waist, torso, chest } = d;
  const at = (x: number, y: number, z: number) => offset(chest, torso, x, y, z);
  m.shell(pelvis,waist,[[-.19,.36,.27,blue],[.105,.411,.282,cream],[.21,.375,.266,orange],[.27,.36,.25,blue]]);
  m.segment(pelvis,chest,[[0,.245,blue],[.81,.29,cream],[1.16,.187,ink]]);
  m.shell(chest,torso,[
    [-.91,.425,.3,cream],[-.84,.449,.3,cream],[-.47,.398,.284,cream],
    [-.251,.445,.299,cream],[.034,.402,.247,cream],[.082,.197,.191,blue],
  ],10);
  m.shell(at(0,.098,0),torso,[[0,.205,.196,blue],[.063,.199,.194,orange]]);
  for (const sign of [-1,1]) {
    m.band(at(.182 * sign,.043,.18), at(.012 * sign,-.115,.275),.042,blue);
    m.band(at(.349 * sign,.026,.122), at(.407 * sign,-.329,.111),.037,orange);
    m.band(at(.385 * sign,-.325,.071),at(.423 * sign,-.835,.079),.044,blue);
  }
  // The numerals sit on the torso itself, following leans and spins.
  for (const face of detail ? [1,-1] : [1]) {
    const print = (x: number, y: number, w: number, h: number) =>
      m.box(at(face * x, y, face * .304), torso, w, h, .013, blue);
    for (const center of [-.121,.121]) {
      for (const y of [-.242,-.417,-.592]) print(center,y,.094,.027);
      print(center + (center < 0 ? .068 : -.068),-.328,.026,.076);
      print(center - .068,-.505,.026,.076);
    }
    print(.189,-.505,.026,.076);
  }
}

function jacket(m: Mesh, d: Dancer, skin: SkinId, detail: boolean) {
  const [primary, secondary, light] = paints[skin];
  if (skin === 'ny26') return jersey(m, d, detail);
  const { chest, torso, waist, pelvis } = d;
  const at = (x: number, y: number, z: number) => offset(chest, torso, x, y, z);
  const vest = skin === 'vesper', racer = skin === 'blaze';
  const hem = vest ? -.58 : skin === 'echo' ? -.924 : -.78;
  const bulk = vest ? .88 : racer ? .93 : 1;
  m.segment(pelvis, chest, [[-.078,.314,ink],[.29,.312,midnight],[.71,.32,ink],[1,.37,ink]]);
  m.shell(pelvis, waist, [[-.191,.345,.238,ink],[.044,.393,.259,midnight],[.174,.342,.233,ink],[.24,.332,.235,secondary]]);
  m.box(offset(pelvis,waist,0,.142,.247),waist,.084,.051,.022,light);
  m.shell(chest, torso, [
    [hem,.377 * bulk,.28,ink], [hem + .081,.416 * bulk,.301,secondary],
    [-.3,.478 * bulk,.33,primary],[-.09,.53 * bulk,.307,primary],
    [.038,.491 * bulk,.251,primary],[.163,.238,.195,secondary],
  ], 10);
  m.shell(at(0,.12,0),torso,[
    [-.05,.259,.21,ink],[.036,.252,.247,secondary],[.104,.224,.211,vest ? primary : ink],
  ]);
  if (skin === 'midnight') {
    // Lift the collar above the shoulder line and split the lapels at the zip.
    m.shell(at(0,.1,-.179),torso,[[0,.28,.14,secondary],[.19,.495,.192,primary],[.228,.51,.204,ink]]);
    m.box(at(0,-.39,.311),torso,.022,.363,.014,0xd3ac97);
    for (const side of [-1,1]) {
      m.segment(at(side * .034,-.509,.333),at(side * .405,.051,.188),[[0,.044,ink],[.78,.128,secondary],[1,.043,ink]],4);
      m.band(at(side * .14,-.646,.28),at(side * .332,-.511,.209),.027,ink);
      m.band(at(side * .389,-.039,-.211),at(side * .022,-.53,-.313),.086,secondary);
    }
    return;
  }
  // A dark placket and two diagonal chevrons make torso turns legible.
  m.box(at(0,hem * .5,.302),torso,.036,-hem * .443,.022,ink);
  for (const side of [-1,1]) {
    const stripe = racer ? secondary : vest ? light : midnight;
    m.band(at(side * .017,-.363,.328),at(side * .369,-.082,.215),.056,stripe);
    if (detail) {
      m.band(at(side * .025,-.449,.316),at(side * .338,-.205,.261),.018,vest ? white : light);
      m.band(at(side * .317,-.189,-.25),at(side * .024,-.438,-.323),.064,stripe);
    }
    if (vest) {
      m.segment(offset(pelvis,waist,side * .261,.19,-.128), offset(pelvis,waist,side * .416,-.49,-.326),
        [[0,.094,primary],[.72,.197,secondary],[1,.17,primary]], 5);
    }
  }
  if (skin === 'echo') m.box(at(0,-.626,.297),torso,.258,.099,.045,secondary);
  if (skin === 'nova') m.shell(at(0,.028,-.21),torso,[[-.23,.319,.18,primary],[.097,.418,.214,primary],[.168,.34,.17,primary]]);
}

export function dress(m: Mesh, d: Dancer, skin: SkinId, levels: Levels, detail: boolean) {
  const [primary, secondary, light] = paints[skin];
  const racer = skin === 'blaze', slim = skin === 'vesper';
  const ball = skin === 'ny26', bat = skin === 'midnight';
  const fabric = bat ? 0xbc142e : slim ? 0x8b5de6 : secondary;
  m.dim(detail ? 1 : .68 + .13 * levels.other);
  jacket(m, d, skin, detail);
  helmet(m, d, skin, levels.vocals, detail);
  for (const { arm, leg, sign, shoe } of d.sides) {
    const { start: shoulder, joint: elbow, end: wrist } = arm;
    const { start: hip, joint: knee, end: ankle } = leg;
    const sleeve = ball ? 0x204e9b : slim ? secondary : primary;
    const radius = slim ? .13 : racer || ball ? .16 : .195;
    m.segment(shoulder, elbow, [
      [-.24,.105,sleeve],[.05,radius,sleeve],[.46,radius * 1.04,sleeve],
      [.57,radius,racer || bat ? secondary : white],[.89,radius * .86,sleeve],[1.1,.133,midnight],
    ]);
    m.segment(elbow, wrist, [
      [-.14,.115,midnight],[.18,.156,slim ? primary : ball ? light : sleeve],[.68,.13,ball && sign === 1 ? secondary : sleeve],
      [.81,.121,secondary],[.91,.124,light],[1,.098,ink],
    ]);
    const palm = add(wrist, times(unit(sub(wrist,elbow)),.152));
    m.segment(wrist,palm,[[-.18,.085,ink],[.44,.128,ink],[1.25,.114,rubber],[1.52,.074,ink]]);
    if (detail) {
      m.band(lerp(wrist,palm,.48),offset(palm,d.torso,-sign * .103,.041,.067),.057,secondary);
      m.band(lerp(wrist,palm,.94),lerp(wrist,palm,1.06),.12,primary);
    }
    if (ball) {
      // Loose shorts over dark compression tights, cuff stripes and high-tops.
      m.segment(hip,knee,[
        [-.12,.178,primary],[.168,.226,primary],[.48,.229,primary],[.535,.235,light],
        [.616,.234,secondary],[.64,.222,primary],[.652,.153,ink],[1.097,.133,ink],
      ],8);
      m.segment(knee,ankle,[
        [-.09,.132,ink],[.32,.154,ink],[.482,.134,secondary],[.531,.135,light],
        [.8,.135,primary],[1.015,.147,secondary],
      ]);
    } else {
      m.segment(hip,knee,[
        [-.138,.139,ink],[.153,.224,midnight],[.45,.209,fabric],[.53,.206,racer ? white : ink],
        [.87,.161,fabric],[1.07,.143,ink],
      ],8);
      m.segment(knee,ankle,[
        [-.09,.131,ink],[.113,.175,ink],[.3,.168,slim ? fabric : midnight],
        [.69,.127,racer ? primary : fabric],[.762,.131,primary],[1.05,.099,ink],
      ]);
      const pad = add(knee,times(shoe.z,.111));
      m.box(pad,shoe,.115,.119,.063,racer ? primary : ink);
      if (detail) m.box(offset(pad,shoe,0,.028,.066),shoe,.074,.016,.008,light);
    }
    const sole = offset(ankle,shoe,0,0,.094);
    m.shell(sole,shoe,[
      [-.159,.161,.32,ink],[-.116,.179,.35,white],[-.064,.174,.332,white],
      [.027,.166,.311,ball ? light : bat ? secondary : primary],[.081,.148,.235,secondary],
    ]);
    m.box(offset(ankle,shoe,0,.033,-.024),shoe,.139,.11,.17,bat ? ink : primary);
    if (detail) {
      m.box(offset(sole,shoe,0,.034,.178),shoe,.092,.031,.062,white);
      m.box(offset(sole,shoe,sign * .145,-.033,.029),shoe,.019,.035,.098,secondary);
    }
  }
}
