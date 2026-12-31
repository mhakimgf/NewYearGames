import { Router } from 'express';
import {
  CreateQuestionSchema,
  QuestionCategorySchema,
  RoomCodeSchema,
  UpdateQuestionSchema,
} from '@sipaling/shared';
import { requireHostAuth } from '../services/auth';
import {
  createQuestion,
  deleteQuestion,
  listQuestions,
  updateQuestion,
} from '../services/questionService';

export const questionsRouter = Router();

questionsRouter.get('/', async (req, res) => {
  try {
    const rawCode = typeof req.query.roomCode === 'string' ? req.query.roomCode : undefined;
    const rawCategory = typeof req.query.category === 'string' ? req.query.category : undefined;

    let roomCode: string | undefined;
    if (rawCode && rawCode.trim()) {
      const parsedCode = RoomCodeSchema.safeParse(rawCode);
      if (!parsedCode.success) {
        res.status(400).json({ error: 'Kode room tidak valid' });
        return;
      }
      roomCode = parsedCode.data;
    }

    let category;
    if (rawCategory && rawCategory.trim()) {
      const parsedCat = QuestionCategorySchema.safeParse(rawCategory.trim().toUpperCase());
      if (!parsedCat.success) {
        res.status(400).json({ error: 'Kategori pertanyaan tidak valid' });
        return;
      }
      category = parsedCat.data;
    }

    const questions = await listQuestions(roomCode, category);
    res.json({ questions });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat pertanyaan' });
  }
});

questionsRouter.post('/', requireHostAuth, async (req, res) => {
  try {
    const parsed = CreateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data pertanyaan tidak valid' });
      return;
    }
    const question = await createQuestion(
      parsed.data.roomCode,
      parsed.data.text,
      parsed.data.category
    );
    res.status(201).json({ question });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah pertanyaan' });
  }
});

questionsRouter.patch('/:id', requireHostAuth, async (req, res) => {
  try {
    const parsed = UpdateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Data pertanyaan tidak valid' });
      return;
    }
    const question = await updateQuestion(String(req.params.id ?? ''), parsed.data.roomCode, {
      text: parsed.data.text,
      category: parsed.data.category,
    });
    res.json({ question });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui pertanyaan' });
  }
});

questionsRouter.delete('/:id', requireHostAuth, async (req, res) => {
  try {
    const rawCode = (req.query.roomCode ?? req.body?.roomCode) as string | undefined;
    const parsedCode = RoomCodeSchema.safeParse(rawCode);
    if (!parsedCode.success) {
      res.status(400).json({ error: 'Kode room wajib disertakan' });
      return;
    }
    await deleteQuestion(String(req.params.id ?? ''), parsedCode.data);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus pertanyaan' });
  }
});
