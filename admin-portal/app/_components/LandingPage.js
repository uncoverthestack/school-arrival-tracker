import { Navbar } from './landing/Navbar'
import { Hero } from './landing/Hero'
// Stats intentionally left out — its 4 cards (check-in modes, alert channels,
// live dashboard) duplicated Features' cards almost 1:1, same icons included,
// right before the section that covers the same ground in more detail.
// Component kept in ./landing/Stats.js in case it's reworked into real
// scale/trust metrics later, just not rendered here.
import { Features } from './landing/Features'
import { WhyUs } from './landing/WhyUs'
import { Pricing } from './landing/Pricing'
import { Footer } from './landing/Footer'
import { StickyMobileCTA } from './landing/StickyMobileCTA'

export function LandingPage() {
  return (
    <div data-theme="dark" className="dark min-h-screen overflow-x-hidden bg-[#101010] font-kiosk text-white pb-16 md:pb-0">
      <Navbar />
      <Hero />
      <Features />
      <WhyUs />
      <Pricing />
      <Footer />
      <StickyMobileCTA />
    </div>
  )
}
