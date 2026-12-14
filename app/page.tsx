import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { BottomNav } from '@/components/layout/BottomNav';
import { Hero } from '@/components/home/Hero';
import { ServiceabilityCheck } from '@/components/home/ServiceabilityCheck';
import { HowItWorks } from '@/components/home/HowItWorks';
import { BasketShowcase } from '@/components/home/BasketShowcase';
import { FarmJourney } from '@/components/home/FarmJourney';
import { FAQ } from '@/components/home/FAQ';
import { BasketService } from '@/services/basket.service';
import { SanityService } from '@/services/sanity.service';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function HomePage() {
  const [baskets, rawHomeContent] = await Promise.all([
    BasketService.getActiveBaskets(),
    SanityService.getHomePageContent().catch((err) => {
      console.warn('[HomePage] Sanity homePageContent fallback:', err);
      return null;
    }),
  ]);

  const homeContent = rawHomeContent
    ? { ...rawHomeContent, benefitPills: undefined, trustIndicators: undefined }
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900 pb-16 md:pb-0">
      <Header />
      <main className="flex-1">
        <Hero initialContent={homeContent} />
        <BasketShowcase baskets={baskets} />
        <HowItWorks
          tagline={homeContent?.howTagline}
          title={homeContent?.howTitle}
          subtitle={homeContent?.howSubtitle}
          steps={homeContent?.howSteps}
        />
        <FarmJourney
          tagline={homeContent?.journeyTagline}
          title={homeContent?.journeyTitle}
          subtitle={homeContent?.journeySubtitle}
          steps={homeContent?.journeySteps}
        />
        <ServiceabilityCheck />
        <FAQ
          tagline={homeContent?.faqTagline}
          title={homeContent?.faqTitle}
          faqs={homeContent?.faqs}
        />
      </main>
      <Footer />
      <BottomNav />
    </div>
  );
}

