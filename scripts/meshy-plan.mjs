import { styles } from '../src/options.js'

export const pilotPrompt = 'One isolated stylized vinyl toy hairpiece, removable bob hair for a round chibi head. Swept side part, two broad rounded swoops over forehead, solid smooth volumes, backed by a round cap with no noisy strands. Only a detached hairpiece, no head, face, skin, neck, mannequin, stand, base, or props. Compact simple geometry, symmetric overall footprint, front faces +Z, upright Y. A clean untextured closed mesh for a modular collectible character.'

export const cost = 5

const vestPrompt = 'Puffy expedition vest on top of a shirt, solid shoulder ends. Two roomy chunky rectangular front patch pockets with rounded flap tops, two broad quilted horizontal contours below, slightly padded V collar and a short thick center seam. Keep layers all fused to the same smooth closed body. Single closed torso for a round vinyl chibi figure. Model only the filled garment core from clavicle to waist, with wide blunt solid shoulder ends, a gently tapered continuous sidewall, blunt waist hem and solid back. Upright Y; front +Z. No head, arms, hands, legs, hollow shell, display base, mannequin, separate-floating parts, labels, or lettering. Keep every major detail attached and shaped in broad solid relief.'

const descriptions = {
  hair: [
    'A removable side-part hairpiece with two broad swept locks and a rounded bob cap.',
    'A removable cap of eight chunky rounded curls around one central rounded cluster.',
    'A short removable hairpiece with a raised quiff sweeping from left to right.',
    'A chin-length removable bob hairpiece with thick straight fringe and two rounded side locks.',
    'A swept-back removable hairpiece with a prominent round bun at the high back.',
    'A removable doll hairpiece with two large round space buns high on opposite sides, attached to a smoothly rounded scalp cap with a short center-parted fringe.',
    'One removable shoulder-length wavy hairstyle for a round vinyl doll. A center part, a smooth rounded crown and two thick wavy locks falling past the shoulders. Keep a wide open U-shaped face opening between the locks. The back is a continuous flowing curtain of thick rounded waves. Make the hairstyle a single solid part. No face, head, visible skin, neck, bust, facial features, hair accessories, or individual strands.'
  ],
  eyes: [
    'One dark raised eye shaped like a tall rounded bean, with a slightly inward tilt.',
    'One expressive round raised vinyl eye, a circular domed button with a broad border lip.',
    'One low, elongated sleepy eye, a narrow almond-shaped dome with a clean tapered inner corner.',
    'One closed smiling eye, a short raised arch with round ends.',
    'One small rounded eye with an expressive raised brow. Join the details discreetly along the flat back.',
    'One puffy five-point star cabochon used as a single eye. A clearly visible five-point silhouette with soft tips, one point straight up, domed face and flat back. The plain raised star is the whole eye. No eye socket, iris, surrounding ring or lettering.'
  ],
  nose: [
    'A tiny protruding round button nose with a flat back.',
    'A broad softly rounded bulb nose with a flat back.',
    'A slender vertically elongated nose with a bridge, rounded tip, and flat back.',
    'A wide shallow nose with a low bridge, rounded edges, and a flat back.',
    'A little projecting rounded wedge nose with a soft point and flat back.'
  ],
  mouth: [
    'One short raised smiling mouth in a swooping upward arc with rounded ends and a flat back.',
    'One broad, expressive open smile with a recessed oval center and a thick rounded rim.',
    'One tiny surprised open mouth formed by a thick smooth oval ring with a shallow recessed center.',
    'One slightly off-center smiling lip, upturned on one side and thin on the other.',
    'One broad open laugh with a curved crescent rim and softly rounded corners.'
  ],
  ears: [
    'One right-side ear with a classic curved outer rim and shallow recessed inner fold.',
    'One right-side ear shaped like a softly rounded little disk with a shallow centered dimple.',
    'One tall right-side ear with a vertically elongated, slightly tapered outline.',
    'One broad right-side ear that projects outward, with a smooth shallow inner bowl.',
    'One small right-side ear with a round stud fused to the lower lobe.',
    'One right-side elfin ear with a broad rounded inner root and a tapered tip that reaches diagonally up and out toward positive X. Skin-like shallow inner fold, gently rounded silhouette and solid back.'
  ],
  body: [
    'One soft round closed torso wearing a classic crew-neck T-shirt, with a subtle chest patch and no projecting arms.',
    'One soft round closed torso wearing a hoodie, with a low padded hood at the upper back and two broad drawstrings.',
    'One soft round closed torso wearing a bomber jacket, with a broad zipper seam and a distinct waistband.',
    'One soft round closed torso wearing a striped T-shirt. Show three subtle raised horizontal stripe bands in geometry.',
    'One soft rounded closed torso wearing bib overalls, with a broad chest bib and two raised shoulder straps.',
    'One round vinyl astronaut suit torso ending at the waist, with a raised circular docking collar, two stout vertical harness ribs, and a raised rectangular control panel at the front. Solid rounded core and softly sloped shoulders with no arms, helmet, gloves, legs, or loose hoses.',
    vestPrompt
  ],
  arms: [
    'One right-side straight relaxed upper sleeve and forearm, a rounded vertical capsule with a cuff and no hand.',
    'One right-side toy arm sleeve, smoothly angled outward with a broad shoulder and round cuff, without a hand.',
    'One right-side toy arm sleeve with a gentle forward bend and a rounded cuff, without a hand.',
    'One right-side toy arm sleeve slightly bent at the elbow. Add a simple rounded cuff and omit the hand.',
    'One right-side toy arm sleeve with a gentle backward sweep, fitted shoulder and rounded cuff, without a hand.'
  ],
  shoes: [
    'One right-foot chunky lace-up sneaker with a fat rounded toe, understated broad laces, and a flat sole.',
    'One right-foot ankle boot with a rounded toe, thicker heel, straight cuff and broad flat sole.',
    'One right-foot skate shoe, a low broad sneaker with a flat cupsole and rounded toe.',
    'One right-foot slip-on loafer with smooth uppers, a single broad strap and a flat sole.',
    'One right-foot toy clog with a tall round toe, open heel, and flat sole.',
    'One right-foot cartoon astronaut moon boot with a very puffy rounded toe, a broad ribbed ankle cuff, two blunt horizontal bands and a visibly thick flat sole. Broad toe extends toward positive Z.'
  ],
  extras: [
    'One pair of thick round eyeglass frames with open lens holes, a short joined bridge, and close-fitting temple ends.',
    'One softly curved, low-profile headband for a round chibi head. Model a continuous crescent arch with blunt rounded ends.',
    'One bow-shaped hair clip, two plump loops joined by a broad center knot and a flush back.',
    'One pair of over-ear headphones, two plump ear cups connected with one smooth curved headband.',
    'One compact satchel, a small rounded rectangular body with a raised flap and broad clasp. Fuse a short diagonal strap across its back.',
    'One solid UFO-shaped hair clip. Flat-backed little badge with a puffy horizontal flying-saucer rim, a half-dome canopy centered above the rim and three raised round lights fused into the rim. Broad front-facing silhouette and no separate parts.'
  ]
}

export const jobs = Object.entries(descriptions).flatMap(([part, options]) => options.map((description, i) => {
  const index = part === 'extras' ? i + 1 : i
  const slot = `${part}-${index}`
  const pairing = ['eyes', 'ears', 'arms', 'shoes'].includes(part) ? ' Make only one side. The outward side points toward positive X.' : ''
  const prompt = slot === 'body-6' ? description : `${description}${pairing} Make only this isolated modular part of a round vinyl chibi collectible. Simple smooth large forms with smooth closed geometry. Upright Y, front faces positive Z. No surrounding person, mannequin, stand, pedestal, background or additional objects.`
  return { slot, part, index, label: styles[part][index], prompt }
}))

export function identifyPrompt(prompt) {
  if (prompt === pilotPrompt) return jobs[0]
  return jobs.find(job => job.prompt === prompt)
}

export function previewRequest(job) {
  return {
    mode: 'preview',
    ai_model: 'meshy-t2',
    model_type: 'smart-topology',
    target_polycount: job.slot === 'body-6' ? 2600 : 1000,
    target_formats: ['glb'],
    prompt: job.prompt
  }
}
