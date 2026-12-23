import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  Checkbox,
  Dialog,
  Divider,
  DropdownMenu,
  EmptyState,
  Input,
  PageHeader,
  PasswordInput,
  RadioGroup,
  SectionHeader,
  Select,
  Skeleton,
  Spinner,
  Tabs,
  Textarea,
  Toast,
} from '../src/components/ui/index.js';
import { ProtectedRoute } from '../src/components/guards/ProtectedRoute.js';
import { ThemeProvider } from '../src/context/ThemeContext.js';
import { AuthProvider } from '../src/context/AuthContext.js';
import { LandingPage } from '../src/pages/LandingPage.js';
import { LoginPage } from '../src/pages/auth/LoginPage.js';
import { RegisterPage } from '../src/pages/auth/RegisterPage.js';
import { ForgotPasswordPage } from '../src/pages/auth/ForgotPasswordPage.js';
import { NotFoundPage } from '../src/pages/NotFoundPage.js';

describe('Phase 4 Design System & Reusable UI Components', () => {
  it('Button enforces type="button" default, loading lock, disabled state, and ButtonLink avoids nested buttons', () => {
    const defaultBtn = renderToStaticMarkup(<Button>Save</Button>);
    expect(defaultBtn).toContain('type="button"');

    const loadingBtn = renderToStaticMarkup(
      <Button variant="destructive" size="lg" isLoading>
        Deleting
      </Button>
    );
    expect(loadingBtn).toContain('disabled=""');
    expect(loadingBtn).toContain('aria-busy="true"');

    const iconBtn = renderToStaticMarkup(
      <Button size="icon" aria-label="Close panel">
        X
      </Button>
    );
    expect(iconBtn).toContain('aria-label="Close panel"');

    const linkBtn = renderToStaticMarkup(
      <MemoryRouter>
        <ButtonLink to="/dashboard" variant="outline">
          Go to Dashboard
        </ButtonLink>
      </MemoryRouter>
    );
    expect(linkBtn).toContain('<a ');
    expect(linkBtn).toContain('href="/dashboard"');
    expect(linkBtn).not.toContain('<button');
  });

  it('Form controls associate labels, required indicators, aria-invalid, and error/helper descriptions', () => {
    const inputHtml = renderToStaticMarkup(
      <Input label="Student Email" required error="Invalid email address" placeholder="name@university.edu" />
    );
    expect(inputHtml).toContain('<label');
    expect(inputHtml).toContain('for="');
    expect(inputHtml).toContain('(required)');
    expect(inputHtml).toContain('aria-invalid="true"');
    expect(inputHtml).toContain('aria-describedby="');
    expect(inputHtml).toContain('role="alert"');
    expect(inputHtml).toContain('Invalid email address');

    const pwdHtml = renderToStaticMarkup(<PasswordInput label="Password" helperText="Minimum 8 chars" />);
    expect(pwdHtml).toContain('type="password"');
    expect(pwdHtml).toContain('aria-label="Show password"');
    expect(pwdHtml).toContain('Minimum 8 chars');

    const selectHtml = renderToStaticMarkup(
      <Select
        label="Role"
        options={[
          { value: 'EDITOR', label: 'Editor' },
          { value: 'VIEWER', label: 'Viewer' },
        ]}
      />
    );
    expect(selectHtml).toContain('<select');
    expect(selectHtml).toContain('Editor');

    const textareaHtml = renderToStaticMarkup(<Textarea label="Bio" error="Too short" />);
    expect(textareaHtml).toContain('<textarea');
    expect(textareaHtml).toContain('Too short');

    const checkHtml = renderToStaticMarkup(<Checkbox label="Accept guidelines" />);
    expect(checkHtml).toContain('type="checkbox"');

    const radioHtml = renderToStaticMarkup(
      <RadioGroup
        name="mode"
        label="Study mode"
        value="video"
        onChange={() => {}}
        options={[
          { value: 'video', label: 'Video' },
          { value: 'chat', label: 'Chat' },
        ]}
      />
    );
    expect(radioHtml).toContain('<fieldset');
    expect(radioHtml).toContain('type="radio"');
  });

  it('Content & feedback components render accessible roles, initials fallback, and non-nested EmptyState actions', () => {
    const avatarHtml = renderToStaticMarkup(<Avatar name="Priya Sharma" />);
    expect(avatarHtml).toContain('role="img"');
    expect(avatarHtml).toContain('aria-label="Priya Sharma avatar"');
    expect(avatarHtml).toContain('>PS<');

    const badgeHtml = renderToStaticMarkup(<Badge variant="success">Email Verified</Badge>);
    expect(badgeHtml).toContain('Email Verified');

    const alertHtml = renderToStaticMarkup(
      <Alert variant="error" title="Request Failed" onClose={() => {}}>
        Could not update session.
      </Alert>
    );
    expect(alertHtml).toContain('role="alert"');
    expect(alertHtml).toContain('aria-label="Dismiss alert"');

    const emptyHtml = renderToStaticMarkup(
      <MemoryRouter>
        <EmptyState
          title="No sessions"
          description="Schedule a study session to get started."
          action={{ label: 'Find Partners', href: '/discover' }}
        />
      </MemoryRouter>
    );
    expect(emptyHtml).toContain('<a ');
    expect(emptyHtml).not.toContain('<button');

    const cardHtml = renderToStaticMarkup(
      <Card variant="elevated">
        <PageHeader title="Study Sessions" description="Manage upcoming meetings" />
        <Divider label="Details" />
        <SectionHeader title="Upcoming" />
        <Skeleton />
        <Spinner label="Loading" />
        <Toast message="Saved changes" />
      </Card>
    );
    expect(cardHtml).toContain('Study Sessions');
    expect(cardHtml).toContain('role="separator"');
    expect(cardHtml).toContain('role="status"');
  });

  it('Interactive overlays and tabs expose accessible ARIA attributes', () => {
    const tabsHtml = renderToStaticMarkup(
      <Tabs
        activeTab="upcoming"
        onChange={() => {}}
        tabs={[
          { id: 'upcoming', label: 'Upcoming', badge: 2 },
          { id: 'past', label: 'Past' },
        ]}
      />
    );
    expect(tabsHtml).toContain('role="tablist"');
    expect(tabsHtml).toContain('role="tab"');
    expect(tabsHtml).toContain('aria-selected="true"');

    const dialogHtml = renderToStaticMarkup(
      <Dialog isOpen={true} onClose={() => {}} title="Confirm Action" description="Review before saving">
        <p>Body</p>
      </Dialog>
    );
    expect(dialogHtml).toContain('role="dialog"');
    expect(dialogHtml).toContain('aria-modal="true"');
    expect(dialogHtml).toContain('aria-labelledby="');
    expect(dialogHtml).toContain('aria-describedby="');
    expect(dialogHtml).toContain('aria-label="Close dialog"');

    const menuHtml = renderToStaticMarkup(
      <DropdownMenu
        trigger={<span>Account</span>}
        items={[{ id: 'profile', label: 'Profile', onClick: () => {} }]}
      />
    );
    expect(menuHtml).toContain('aria-haspopup="menu"');
    expect(menuHtml).toContain('aria-expanded="false"');
  });

  it('index.css defines semantic light/dark tokens and reduced-motion safeguards', () => {
    const cssPath = path.resolve(__dirname, '../src/index.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    expect(css).toContain('--color-bg: 247 248 250;');
    expect(css).toContain('--color-primary: 79 70 229;');
    expect(css).toContain('.dark {');
    expect(css).toContain('--color-bg: 16 19 24;');
    expect(css).toContain('--color-primary: 129 140 248;');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('html.reduce-motion');
    expect(ProtectedRoute).toBeDefined();
  });

  it('Phase 5 redesigned landing, auth, and 404 pages render cleanly with honest claims and accessible semantics', () => {
    const landingHtml = renderToStaticMarkup(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <LandingPage />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(landingHtml).toContain('Find the right people to learn with.');
    expect(landingHtml).toContain('Demonstration Preview');
    expect(landingHtml).not.toContain('4 Peers');
    expect(landingHtml).not.toContain('18ms');
    expect(landingHtml.match(/<main\b/g)?.length).toBe(1);

    const loginHtml = renderToStaticMarkup(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(loginHtml).toContain('Sign in to SkillSwap');
    expect(loginHtml).toContain('Forgot password?');
    expect(loginHtml).not.toContain('Google');

    const registerHtml = renderToStaticMarkup(
      <MemoryRouter>
        <ThemeProvider>
          <AuthProvider>
            <RegisterPage />
          </AuthProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(registerHtml).toContain('Account Information');
    expect(registerHtml).toContain('Academic Information');

    const forgotHtml = renderToStaticMarkup(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );
    expect(forgotHtml).toContain('Reset Password');

    const notFoundHtml = renderToStaticMarkup(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );
    expect(notFoundHtml).toContain('Page Not Found');
    expect(notFoundHtml).toContain('Return to SkillSwap');
    expect(notFoundHtml).not.toContain('<button');
  });
});
