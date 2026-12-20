import { PrismaClient, EpisodeType } from '@prisma/client';

// Academic examples only. A clinician must explicitly approve each version.
const db = new PrismaClient();
async function seed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed solo para desarrollo');
  const examples = [
    { code: 'DEMO-EMB', type: EpisodeType.EMBARAZO, method: null, intervalDays: 28 },
    { code: 'DEMO-PF-MENSUAL', type: EpisodeType.PLANIFICACION, method: 'Mensual', intervalDays: 30 },
    { code: 'DEMO-PF-TRIMESTRAL', type: EpisodeType.PLANIFICACION, method: 'Trimestral', intervalDays: 90 },
  ];
  for (const rule of examples) await db.ruleVersion.upsert({
    where: { code_version: { code: rule.code, version: 1 } }, update: {},
    create: { ...rule, version: 1, warningDays: 7, reminderDays: 7, validFrom: new Date('2026-01-01') },
  });
}
seed().finally(() => db.$disconnect());
