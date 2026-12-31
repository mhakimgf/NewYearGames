import 'dotenv/config';
import { PrismaClient, QuestionCategory } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_QUESTIONS: Array<{ text: string; category: QuestionCategory }> = [
  // KEBIASAAN (5)
  { text: 'Siapa yang paling mungkin telat datang?', category: 'KEBIASAAN' },
  { text: 'Siapa yang paling sering menghilang dari grup?', category: 'KEBIASAAN' },
  { text: 'Siapa yang paling mungkin lupa sedang punya janji?', category: 'KEBIASAAN' },
  { text: 'Siapa yang paling sering bilang OTW padahal belum siap?', category: 'KEBIASAAN' },
  { text: 'Siapa yang paling mungkin menghabiskan uang sebelum gajian?', category: 'KEBIASAAN' },

  // PERCINTAAN (5)
  { text: 'Siapa yang paling mungkin nikah mendadak?', category: 'PERCINTAAN' },
  { text: 'Siapa yang paling mungkin menjadi orang pertama yang punya anak?', category: 'PERCINTAAN' },
  { text: 'Siapa yang paling mungkin punya banyak cerita percintaan?', category: 'PERCINTAAN' },
  { text: 'Siapa yang paling mungkin menangis gara-gara film?', category: 'PERCINTAAN' },
  { text: 'Siapa yang paling mungkin punya kehidupan rahasia?', category: 'PERCINTAAN' },

  // MASA_DEPAN (5)
  { text: 'Siapa yang paling mungkin jadi miliarder?', category: 'MASA_DEPAN' },
  { text: 'Siapa yang paling mungkin punya bisnis rahasia?', category: 'MASA_DEPAN' },
  { text: 'Siapa yang paling mungkin pindah ke luar negeri?', category: 'MASA_DEPAN' },
  { text: 'Siapa yang paling mungkin punya rumah paling besar?', category: 'MASA_DEPAN' },
  { text: 'Siapa yang paling mungkin tetap berteman dengan semua orang 20 tahun lagi?', category: 'MASA_DEPAN' },

  // SOSIAL (5)
  { text: 'Siapa yang paling gampang akrab dengan orang asing?', category: 'SOSIAL' },
  { text: 'Siapa yang paling mungkin menjadi artis?', category: 'SOSIAL' },
  { text: 'Siapa yang paling mungkin menjadi seleb TikTok?', category: 'SOSIAL' },
  { text: 'Siapa yang paling cocok jadi ketua geng?', category: 'SOSIAL' },
  { text: 'Siapa yang paling mungkin menjadi travel influencer?', category: 'SOSIAL' },

  // RECEH (5)
  { text: 'Siapa yang paling mungkin datang tanpa tahu acaranya apa?', category: 'RECEH' },
  { text: 'Siapa yang paling mungkin lupa nama orang yang baru dikenal?', category: 'RECEH' },
  { text: 'Siapa yang paling mungkin salah masuk grup WhatsApp?', category: 'RECEH' },
  { text: 'Siapa yang paling mungkin lupa ulang tahunnya sendiri?', category: 'RECEH' },
  { text: 'Siapa yang paling mungkin tertawa di situasi serius?', category: 'RECEH' },

  // CHAOS (5)
  { text: 'Siapa yang paling mungkin viral karena hal bodoh?', category: 'CHAOS' },
  { text: 'Siapa yang paling mungkin tiba-tiba mengajak liburan?', category: 'CHAOS' },
  { text: 'Siapa yang paling mungkin tetap nongkrong sampai subuh?', category: 'CHAOS' },
  { text: 'Siapa yang paling mungkin mengajak semua orang melakukan hal random?', category: 'CHAOS' },
  { text: 'Siapa yang paling mungkin menghilang dari peradaban?', category: 'CHAOS' },

  // PERSONALITY (5)
  { text: 'Siapa yang paling mungkin bertahan hidup di pulau terpencil?', category: 'PERSONALITY' },
  { text: 'Siapa yang paling mungkin jadi bos yang galak?', category: 'PERSONALITY' },
  { text: 'Siapa yang paling bisa diandalkan saat keadaan darurat?', category: 'PERSONALITY' },
  { text: 'Siapa yang paling mungkin menjadi detektif dadakan?', category: 'PERSONALITY' },
  { text: 'Siapa yang paling mungkin menghabiskan uang untuk makanan?', category: 'PERSONALITY' },

  // RANDOM (5)
  { text: 'Siapa yang paling mungkin punya cerita paling tidak masuk akal?', category: 'RANDOM' },
  { text: 'Siapa yang paling mungkin memenangkan undian?', category: 'RANDOM' },
  { text: 'Siapa yang paling mungkin punya koleksi barang aneh?', category: 'RANDOM' },
  { text: 'Siapa yang paling mungkin punya ide bisnis paling random?', category: 'RANDOM' },
  { text: 'Siapa yang paling mungkin menjadi terkenal secara tidak sengaja?', category: 'RANDOM' },

  // KULI (11)
  { text: 'Siapa yang paling ngaku "santuy" padahal aslinya paling baperan?', category: 'KULI' },
  { text: 'Siapa yang paling haus validasi dan cari perhatian di tongkrongan?', category: 'KULI' },
  { text: 'Siapa yang paling sering ghosting orang tanpa rasa bersalah?', category: 'KULI' },
  { text: 'Siapa yang paling bermuka dua: di depan baik, di belakang julid?', category: 'KULI' },
  { text: 'Siapa yang paling pundungan kalau becandaannya kena ke diri sendiri?', category: 'KULI' },
  { text: 'Siapa yang paling sering sok misterius biar kelihatan keren?', category: 'KULI' },
  { text: 'Siapa yang paling sok bijak ngasih nasihat hidup padahal hidupnya sendiri paling berantakan?', category: 'KULI' },
  { text: 'Siapa yang paling mungkin bakal pundung beneran habis main kategori KULI ini?', category: 'KULI' },
  { text: 'Siapa yang paling jorok kalau lagi makan atau naruh barang sembarangan?', category: 'KULI' },
  { text: 'Siapa yang paling NPC kalo lagi nongkrong?', category: 'KULI' },
  { text: 'Siapa yang paling jarang mandi?', category: 'KULI' },
];

async function main() {
  let createdCount = 0;

  for (const item of DEFAULT_QUESTIONS) {
    const existing = await prisma.question.findFirst({
      where: {
        isDefault: true,
        text: item.text,
      },
    });

    if (!existing) {
      await prisma.question.create({
        data: {
          text: item.text,
          category: item.category,
          isDefault: true,
          isActive: true,
        },
      });
      createdCount++;
    } else if (existing.category !== item.category || !existing.isActive) {
      await prisma.question.update({
        where: { id: existing.id },
        data: { category: item.category, isActive: true },
      });
    }
  }

  const totalDefault = await prisma.question.count({
    where: { isDefault: true, isActive: true },
  });
  console.log(`Seed complete: ${createdCount} inserted, ${totalDefault} total active default questions.`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
