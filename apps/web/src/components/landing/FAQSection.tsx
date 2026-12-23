import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

const FAQS: FAQItem[] = [
  {
    id: 'faq-1',
    question: 'Who is SkillSwap designed for?',
    answer:
      'SkillSwap is built for university and college students who want structured peer learning—connecting study partners by complementary teaching skills, learning goals, and academic context.',
  },
  {
    id: 'faq-2',
    question: 'How does partner discovery rank potential study partners?',
    answer:
      'Partner discovery evaluates overlapping goals, complementary skills, institution, branch, semester, language, and learning mode preferences, and displays concise reasons for each recommendation.',
  },
  {
    id: 'faq-3',
    question: 'Can collaborators edit code and run programs inside code workspaces?',
    answer:
      'Code workspaces provide multi-file collaborative editing powered by Monaco Editor and Yjs synchronization, role-based access (Owner, Editor, Viewer), starter templates, and manual/auto revision history. Arbitrary server-side code execution is intentionally disabled for security.',
  },
  {
    id: 'faq-4',
    question: 'What audio and video capabilities are currently supported?',
    answer:
      'Direct messages support one-to-one peer WebRTC audio and video calling. Study rooms include a local camera/microphone preview panel while full multi-party group video calling is scheduled for a future milestone.',
  },
  {
    id: 'faq-5',
    question: 'How are accounts and collaboration rooms protected?',
    answer:
      'Passwords use Argon2id hashing, sessions rely on HttpOnly JWT cookies with refresh-session validation and CSRF checks, social and workspace features require a verified email address, and every whiteboard, code document, resource, and chat room validates membership and blocks on the server.',
  },
];

export const FAQSection: React.FC = () => {
  const [openId, setOpenId] = useState<string | null>('faq-1');

  return (
    <section id="faq" className="py-14 sm:py-20 bg-background border-b border-border scroll-mt-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-2 mb-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">FAQ</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Common student questions
          </h2>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
          {FAQS.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id}>
                <button
                  type="button"
                  id={`btn-${faq.id}`}
                  aria-expanded={isOpen}
                  aria-controls={`panel-${faq.id}`}
                  onClick={() => setOpenId((prev) => (prev === faq.id ? null : faq.id))}
                  className="w-full px-5 py-4 flex items-center justify-between text-left gap-4 hover:bg-surface-hover/50 transition-colors cursor-pointer"
                >
                  <span className="text-sm sm:text-base font-semibold text-foreground">
                    {faq.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-foreground-secondary shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  id={`panel-${faq.id}`}
                  role="region"
                  aria-labelledby={`btn-${faq.id}`}
                  hidden={!isOpen}
                  className="px-5 pb-4 text-sm text-foreground-secondary leading-relaxed"
                >
                  {faq.answer}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
