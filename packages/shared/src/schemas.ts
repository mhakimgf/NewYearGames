import { z } from 'zod';
import { QUESTION_CATEGORIES } from '@sipaling/config';

const categoryValues = QUESTION_CATEGORIES.map((c) => c.key) as [
  (typeof QUESTION_CATEGORIES)[number]['key'],
  ...(typeof QUESTION_CATEGORIES)[number]['key'][]
];

export const QuestionCategorySchema = z.enum(categoryValues);
export const GameTypeSchema = z.enum(['SI_PALING', 'GAME_ANJING']);
export const SuitChoiceSchema = z.enum(['BATU', 'GUNTING', 'KERTAS']);

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,10}$/, 'Kode room tidak valid');

export const AvatarDataUrlSchema = z
  .string()
  .max(120_000, 'Ukuran foto profil terlalu besar')
  .regex(
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/,
    'Format foto profil harus JPG, PNG, atau WebP'
  );

export const PlayerNameSchema = z
  .string()
  .trim()
  .min(1, 'Nama tidak boleh kosong')
  .max(40, 'Nama maksimal 40 karakter');

export const JoinRoomSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('player'),
    roomCode: RoomCodeSchema,
    playerId: z.string().min(1).optional(),
    playerName: PlayerNameSchema.optional(),
    playerToken: z.string().min(1).optional(),
    avatarDataUrl: AvatarDataUrlSchema.nullable().optional(),
  }),
  z.object({
    role: z.literal('host'),
    roomCode: RoomCodeSchema,
    hostToken: z.string().min(1),
  }),
  z.object({
    role: z.literal('display'),
    roomCode: RoomCodeSchema,
  }),
]);

export const CreatePlayerSchema = z.object({
  name: PlayerNameSchema,
});

export const UpdatePlayerSchema = z.object({
  name: PlayerNameSchema,
});

export const CreateQuestionSchema = z.object({
  roomCode: RoomCodeSchema,
  text: z.string().trim().min(5, 'Pertanyaan minimal 5 karakter').max(220, 'Pertanyaan maksimal 220 karakter'),
  category: QuestionCategorySchema,
});

export const UpdateQuestionSchema = z.object({
  roomCode: RoomCodeSchema,
  text: z.string().trim().min(5, 'Pertanyaan minimal 5 karakter').max(220, 'Pertanyaan maksimal 220 karakter').optional(),
  category: QuestionCategorySchema.optional(),
});

export const StartRoundSchema = z.object({
  questionId: z.string().min(1).optional(),
  category: QuestionCategorySchema.optional(),
  durationSeconds: z.number().int().min(3).max(120).optional(),
});

export const SubmitVoteSchema = z.object({
  roundId: z.string().min(1),
  targetPlayerId: z.string().min(1),
});

export const SetGameModeSchema = z.object({
  gameType: GameTypeSchema,
});

export const AnjingStartRoundSchema = z.object({
  askerPlayerId: z.string().min(1).optional(),
});

export const AnjingSubmitQuestionSchema = z.object({
  roundId: z.string().min(1),
  questionText: z
    .string()
    .trim()
    .min(3, 'Pertanyaan minimal 3 karakter')
    .max(240, 'Pertanyaan maksimal 240 karakter'),
  answererPlayerId: z.string().min(1),
});

export const AnjingSubmitAnswerSchema = z.object({
  roundId: z.string().min(1),
  targetPlayerId: z.string().min(1),
});

export const AnjingRoundActionSchema = z.object({
  roundId: z.string().min(1),
});

export const AnjingDecideChallengerSchema = z.object({
  roundId: z.string().min(1),
  challengerPlayerId: z.string().min(1).nullable().optional(),
});

export const AnjingSubmitSuitSchema = z.object({
  roundId: z.string().min(1),
  choice: SuitChoiceSchema,
});
