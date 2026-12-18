import { hasJetpackEquipped } from './aero.js';
import {
  StrikerClass,
  STRIKER_BASELINE_BODY,
  STRIKER_BASELINE_STATS,
  VALID_GENDERS,
  GENDER_LABELS,
  normalizeGender,
  hasRocketBootsEquipped
} from './striker.js';

export {
  STRIKER_BASELINE_BODY,
  STRIKER_BASELINE_STATS,
  VALID_GENDERS,
  GENDER_LABELS,
  normalizeGender,
  hasJetpackEquipped,
  hasRocketBootsEquipped
};

// Ujednolicony profil bazowy postaci (1:1 ze Strikera, wspolny dla obu plci i botow)
export const UnifiedCharacterClass = StrikerClass;

export const CLASSES = {
  STRIKER: UnifiedCharacterClass,
  OPERATOR: UnifiedCharacterClass,

  // Wsteczna kompatybilnosc ze starymi zapisami i pakietami sieciowymi
  RAPTOR: UnifiedCharacterClass,
  ENFORCER: UnifiedCharacterClass,
  AERO: UnifiedCharacterClass,
  PLAYMAKER: UnifiedCharacterClass,
  SWEEPER: UnifiedCharacterClass
};

export const CLASS_LIST = [
  UnifiedCharacterClass
];

export const DEFAULT_CLASS = UnifiedCharacterClass;
