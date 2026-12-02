// =========================================================================
// PLAYER/LIMBS.JS - CIENKA FASADA MODULU KONCZYN, RAN, EKWIPUNKU I JETPACKA
// Podmoduly w katalogu js/player/limbs/: wounds.js, equipment.js, arms.js, legs.js
// =========================================================================

export {
  drawLimbStump,
  drawBulletPuncture,
  drawShrapnelSlash,
  drawBloodTrickle,
  drawBloodSoak,
  drawBloodSpecks,
  drawTorsoWounds,
  drawHeadWoundsProfile,
  drawHeadWoundsFront,
  drawHeadWoundsAway
} from './limbs/wounds.js';

export {
  drawHandheldTomahawk,
  drawHandheldGrenade,
  drawPlateCarrierOverlay,
  getJetpackNozzlePos,
  drawJetpack
} from './limbs/equipment.js';

export {
  drawTacticalHand,
  renderArm
} from './limbs/arms.js';

export {
  renderIKLeg,
  drawFrontLegOnly
} from './limbs/legs.js';
