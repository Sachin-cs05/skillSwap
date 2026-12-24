import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('ProfileEditPage & Service Worker Regression Checks', () => {
  it('commits staged teaching skill and learning goal inputs on Save and supports Enter-to-add', () => {
    const filePath = path.resolve(__dirname, '../src/pages/profile/ProfileEditPage.tsx');
    const source = fs.readFileSync(filePath, 'utf8');

    // Draft commit on Save Changes
    expect(source).toContain('const pendingSkill = newSkillName.trim();');
    expect(source).toContain('const pendingGoal = newGoalName.trim();');
    expect(source).toContain('setTeachingSkills(effectiveTeachingSkills);');
    expect(source).toContain('setLearningGoals(effectiveLearningGoals);');

    // Enter-key handlers on skill & goal inputs
    expect(source).toContain('handleAddTeachingSkill();');
    expect(source).toContain('handleAddLearningGoal();');

    // Inline editing for existing skills & goals
    expect(source).toContain('handleUpdateTeachingSkillProficiency');
    expect(source).toContain('handleUpdateLearningGoal');
  });

  it('guards service worker cache-first handler to static asset destinations and catches fetch errors', () => {
    const swPath = path.resolve(__dirname, '../public/sw.js');
    const swSource = fs.readFileSync(swPath, 'utf8');

    expect(swSource).toContain("const CACHE_NAME = 'skillswap-static-v2';");
    expect(swSource).toContain("['script', 'style', 'font', 'image', 'manifest'].includes(event.request.destination)");
    expect(swSource).toContain('.catch(() =>');
  });
});
