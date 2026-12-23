import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { Dialog } from '../ui/Dialog.js';
import { Button } from '../ui/Button.js';

export const LandingFooter: React.FC = () => {
  const [legalModal, setLegalModal] = useState<{ title: string; body: string } | null>(null);

  const handleAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('#')) {
      e.preventDefault();
      const target = document.getElementById(href.substring(1));
      if (target) {
        const top = target.getBoundingClientRect().top + window.scrollY - 72;
        window.scrollTo({ top, behavior: 'smooth' });
      }
    }
  };

  return (
    <>
      <footer className="border-t border-border bg-surface text-foreground-secondary py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pb-8 border-b border-border">
            <div className="space-y-3">
              <a
                href="#hero"
                onClick={(e) => handleAnchorClick(e, '#hero')}
                className="inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
                <span className="text-base font-bold text-foreground tracking-tight">
                  Skill<span className="text-primary font-semibold">Swap</span>
                </span>
              </a>
              <p className="text-xs sm:text-sm text-foreground-secondary leading-relaxed">
                Peer-to-peer learning and academic collaboration platform for students. Learn together. Grow together.
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Overview
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li>
                  <a href="#how-it-works" onClick={(e) => handleAnchorClick(e, '#how-it-works')} className="hover:text-foreground">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#capabilities" onClick={(e) => handleAnchorClick(e, '#capabilities')} className="hover:text-foreground">
                    Capabilities
                  </a>
                </li>
                <li>
                  <a href="#showcase" onClick={(e) => handleAnchorClick(e, '#showcase')} className="hover:text-foreground">
                    Product Preview
                  </a>
                </li>
                <li>
                  <a href="#faq" onClick={(e) => handleAnchorClick(e, '#faq')} className="hover:text-foreground">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 text-sm">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Application
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li><Link to="/discover" className="hover:text-foreground">Partner Discovery</Link></li>
                <li><Link to="/sessions" className="hover:text-foreground">Study Sessions</Link></li>
                <li><Link to="/workspace" className="hover:text-foreground">Learning Resources</Link></li>
                <li><Link to="/code" className="hover:text-foreground">Code Workspaces</Link></li>
                <li><Link to="/study-rooms" className="hover:text-foreground">Study Rooms</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5 text-sm">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                Account &amp; Policies
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li><Link to="/register" className="hover:text-foreground">Create Account</Link></li>
                <li><Link to="/login" className="hover:text-foreground">Sign In</Link></li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      setLegalModal({
                        title: 'Privacy Policy',
                        body: 'SkillSwap stores only the account, profile, session, and workspace data required to operate student collaboration. Passwords are hashed using Argon2id, session cookies are HttpOnly, and private resources and workspaces enforce server-side participant authorization.',
                      })
                    }
                    className="hover:text-foreground cursor-pointer text-left"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() =>
                      setLegalModal({
                        title: 'Terms & Honor Code',
                        body: 'Use SkillSwap respectfully for genuine collaborative learning, peer review, and study coordination. Harassment, spam, unauthorized access attempts, or use of the platform to violate academic integrity rules may result in account suspension.',
                      })
                    }
                    className="hover:text-foreground cursor-pointer text-left"
                  >
                    Terms &amp; Honor Code
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-foreground-muted gap-2">
            <p>© {new Date().getFullYear()} SkillSwap. Built for student academic collaboration.</p>
            <p>Learn together. Grow together.</p>
          </div>
        </div>
      </footer>

      <Dialog
        isOpen={Boolean(legalModal)}
        onClose={() => setLegalModal(null)}
        title={legalModal?.title || ''}
        size="md"
        footer={
          <Button variant="primary" size="sm" onClick={() => setLegalModal(null)}>
            Close
          </Button>
        }
      >
        <p className="text-sm text-foreground-secondary leading-relaxed">{legalModal?.body}</p>
      </Dialog>
    </>
  );
};
