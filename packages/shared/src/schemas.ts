import { z } from 'zod';
import { QUESTION_CATEGORIES } from '@sipaling/config';

const categoryValues = QUESTION_CATEGORIES.map((c) => c.key) as [
  (typeof QUESTION_CATEGORIES)[number]['key'],
  ...(typeof QUESTION_CATEGORIES)[number]['key'][]
];

export const QuestionCategorySchema = z.enum(categoryValues);

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{4,10}$/, 'Kode room tidak valid');

export const JoinRoomSchema = z.discriminatedUnion('role', [
  z.object({
    role: z.literal('player'),
    roomCode: RoomCodeSchema,
    playerId: z.string().min(1).optional(),
    playerToken: z.string().min(1).optional(),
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

export const PlayerNameSchema = z
  .string()
  .trim()
  .min(1, 'Nama tidak boleh kosong')
  .max(40, 'Nama maksimal 40 karakter');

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
