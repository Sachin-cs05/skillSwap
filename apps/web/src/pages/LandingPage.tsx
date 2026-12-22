import React from 'react';
import { LandingNavbar } from '../components/landing/LandingNavbar.js';
import { HeroSection } from '../components/landing/HeroSection.js';
import { HowItWorksSection } from '../components/landing/HowItWorksSection.js';
import { FeaturesSection } from '../components/landing/FeaturesSection.js';
import { ProductShowcase } from '../components/landing/ProductShowcase.js';
import { FAQSection } from '../components/landing/FAQSection.js';
import { FinalCTASection } from '../components/landing/FinalCTASection.js';
import { LandingFooter } from '../components/landing/LandingFooter.js';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary/20 selection:text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:text-sm focus:font-semibold focus:shadow-md"
      >
        Skip to main content
      </a>

      <LandingNavbar />

      <main id="main-content" className="flex-1">
        <HeroSection />
        <HowItWorksSection />
        <FeaturesSection />
        <ProductShowcase />
        <FAQSection />
        <FinalCTASection />
      </main>

      <LandingFooter />
    </div>
  );
};
