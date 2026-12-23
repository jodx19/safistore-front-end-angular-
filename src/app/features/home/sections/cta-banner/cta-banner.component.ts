import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { RevealDirective } from '../../../../shared/directives/reveal.directive';
import { AiAssistantService } from '../../../../services/ai-assistant.service';

@Component({
  selector: 'app-cta-banner',
  standalone: true,
  imports: [ButtonComponent, RevealDirective, RouterModule],
  template: `
    <section class="py-24 px-6 overflow-hidden">
      <div
        appReveal
        class="max-w-[1100px] mx-auto relative bg-gradient-to-br from-brand-dark/80 to-brand-card/80 border border-white/10 rounded-[40px] p-10 md:p-20 overflow-hidden">

        <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-brand-blue/10 blur-[120px] rounded-full pointer-events-none"></div>

        <div class="flex flex-col lg:flex-row items-center gap-16 relative z-10">

          <div class="w-full lg:w-[40%] flex justify-center relative">
            <img src="/assets/images/headphones.png" alt="Headphones" class="w-[260px] max-w-full object-contain drop-shadow-[0_20px_50px_rgba(0,0,0,0.5)] animate-float" />
          </div>

          <div class="w-full lg:w-[60%] text-center lg:text-left">
            <span class="block text-[11px] font-semibold text-brand-blue tracking-[0.3em] uppercase mb-4">NEED A HAND?</span>
            <h2 class="font-display text-4xl md:text-5xl lg:text-[52px] font-extrabold text-white leading-tight mb-6">
              Find the right <span class="bg-gradient-to-r from-brand-blue to-brand-purple bg-clip-text text-transparent">product</span> faster
            </h2>
            <p class="text-[15px] text-brand-white/60 leading-relaxed max-w-[480px] mb-10 mx-auto lg:mx-0">
              Browse the full catalog or ask our AI assistant about products, prices, stock, shipping and returns. Every answer shows whether it came from the AI, live store data, or the store guide.
            </p>

            <div class="flex flex-wrap gap-4 justify-center lg:justify-start">
              <a routerLink="/products" class="contents">
                <app-button variant="primary" size="lg">Browse All Products</app-button>
              </a>
              <app-button variant="secondary" size="lg" (onClick)="openAssistant()">Ask Safi AI</app-button>
            </div>

            <div class="flex flex-wrap items-center gap-6 mt-12 justify-center lg:justify-start">
              <div class="flex items-center gap-2 text-xs text-white/80">
                <span class="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true"></span>
                SECURE CHECKOUT
              </div>
              <div class="flex items-center gap-2 text-xs text-white/80">
                <span class="w-1.5 h-1.5 rounded-full bg-accent-blue" aria-hidden="true"></span>
                ORDER TRACKING
              </div>
              <div class="flex items-center gap-2 text-xs text-white/80">
                <span class="w-1.5 h-1.5 rounded-full bg-accent-purple" aria-hidden="true"></span>
                AI ASSISTANT
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  `,
})
export class CtaBannerComponent {
  private assistant = inject(AiAssistantService);

  openAssistant(): void {
    this.assistant.open();
  }
}
