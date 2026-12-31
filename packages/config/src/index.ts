export const DEFAULT_PARTICIPANTS = [
  'Aji',
  'Dhila',
  'Dzul',
  'Chika',
  'Obi',
  'Aghni',
  'Fajar',
  'Vey',
  'Bot',
  'Nisa',
  'Gusman',
  'Nadya',
  'Yosef',
  'Nea',
  'Sasha',
  'Thaya',
  'Neng',
  'Ean',
  'Dennis',
  'Zikry',
  'Galih',
  'Hakim',
  'Mita',
  'Ojan',
] as const;

export const QUESTION_CATEGORIES = [
  { key: 'RECEH', label: 'Receh' },
  { key: 'KEBIASAAN', label: 'Kebiasaan' },
  { key: 'PERCINTAAN', label: 'Percintaan' },
  { key: 'MASA_DEPAN', label: 'Masa Depan' },
  { key: 'SOSIAL', label: 'Sosial' },
  { key: 'CHAOS', label: 'Chaos' },
  { key: 'PERSONALITY', label: 'Personality' },
  { key: 'RANDOM', label: 'Random' },
  { key: 'KULI', label: 'Kuli' },
] as const;

export type QuestionCategoryKey = (typeof QUESTION_CATEGORIES)[number]['key'];

export const CATEGORY_LABEL_MAP: Record<QuestionCategoryKey, string> = {
  RECEH: 'Receh',
  KEBIASAAN: 'Kebiasaan',
  PERCINTAAN: 'Percintaan',
  MASA_DEPAN: 'Masa Depan',
  SOSIAL: 'Sosial',
  CHAOS: 'Chaos',
  PERSONALITY: 'Personality',
  RANDOM: 'Random',
  KULI: 'Kuli',
};

export const DEFAULT_VOTING_DURATION_SECONDS = 20;

export const ANJING_SUIT_WINS_TO_VICTORY = 3;

export const PALETTE = {
  bg: '#17152B',
  surface: '#302B4D',
  yellow: '#FFE66D',
  purple: '#A78BFA',
  blue: '#38BDF8',
  white: '#FFFFFF',
} as const;
