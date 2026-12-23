import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { hashPassword } from '../utils/security.js';
import { logger } from '../utils/logger.js';

const DEV_SAMPLE_SKILLS = [
  { name: 'TypeScript', category: 'Programming' },
  { name: 'React', category: 'Frontend' },
  { name: 'Node.js', category: 'Backend' },
  { name: 'PostgreSQL', category: 'Databases' },
  { name: 'Python', category: 'Programming' },
  { name: 'Data Structures & Algorithms', category: 'Computer Science' },
  { name: 'System Design', category: 'Architecture' },
  { name: 'Linear Algebra', category: 'Mathematics' },
];

const DEV_SAMPLE_STUDENTS = [
  {
    email: 'alex.demo@skillswap.local',
    fullName: 'Alex Demo (Sample Student)',
    college: 'Sample Institute of Technology',
    degree: 'B.Tech',
    branch: 'Computer Science',
    semester: '5th Semester',
    bio: '[Development Sample] Studying distributed systems and algorithms with peers.',
    teachingSkills: ['TypeScript', 'React'],
    learningGoals: ['System Design', 'PostgreSQL'],
  },
  {
    email: 'priya.demo@skillswap.local',
    fullName: 'Priya Demo (Sample Student)',
    college: 'Sample Institute of Technology',
    degree: 'B.Tech',
    branch: 'Computer Science',
    semester: '5th Semester',
    bio: '[Development Sample] Focused on backend engineering and database internals.',
    teachingSkills: ['PostgreSQL', 'Node.js'],
    learningGoals: ['TypeScript', 'Data Structures & Algorithms'],
  },
];

async function runDevelopmentSeed(): Promise<void> {
  if (env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script when NODE_ENV=production');
  }

  logger.info('[SEED] Running repeatable development-only seed for SkillSwap...');

  // 1. Ensure baseline skills exist
  const skillMap = new Map<string, string>();
  for (const skill of DEV_SAMPLE_SKILLS) {
    const record = await prisma.skill.upsert({
      where: { name: skill.name },
      update: { category: skill.category },
      create: { name: skill.name, category: skill.category },
    });
    skillMap.set(skill.name, record.id);
  }

  // 2. Upsert clearly labeled sample development student accounts
  const devSamplePasswordHash = await hashPassword('SkillSwapDev2026!');

  for (const student of DEV_SAMPLE_STUDENTS) {
    const user = await prisma.user.upsert({
      where: { email: student.email },
      update: {
        fullName: student.fullName,
        isEmailVerified: true,
      },
      create: {
        email: student.email,
        passwordHash: devSamplePasswordHash,
        fullName: student.fullName,
        isEmailVerified: true,
      },
    });

    const profile = await prisma.studentProfile.upsert({
      where: { userId: user.id },
      update: {
        college: student.college,
        degree: student.degree,
        branch: student.branch,
        semester: student.semester,
        bio: student.bio,
      },
      create: {
        userId: user.id,
        college: student.college,
        degree: student.degree,
        branch: student.branch,
        semester: student.semester,
        bio: student.bio,
      },
    });

    for (const skillName of student.teachingSkills) {
      const skillId = skillMap.get(skillName);
      if (!skillId) continue;
      await prisma.userTeachingSkill.upsert({
        where: { profileId_skillId: { profileId: profile.id, skillId } },
        update: {},
        create: { profileId: profile.id, skillId, proficiency: 'INTERMEDIATE' },
      });
    }

    for (const goalName of student.learningGoals) {
      const skillId = skillMap.get(goalName);
      if (!skillId) continue;
      await prisma.userLearningGoal.upsert({
        where: { profileId_skillId: { profileId: profile.id, skillId } },
        update: {},
        create: {
          profileId: profile.id,
          skillId,
          priority: 'MEDIUM',
          targetDescription: 'Development sample learning goal',
        },
      });
    }
  }

  logger.info(
    `[SEED] Completed: ${DEV_SAMPLE_SKILLS.length} skills and ${DEV_SAMPLE_STUDENTS.length} sample dev accounts ensured.`
  );
}

runDevelopmentSeed()
  .catch((error) => {
    logger.error('[SEED] Failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
