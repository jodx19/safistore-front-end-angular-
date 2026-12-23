import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent } from '../../../../components/ui/button/button.component';
import { BadgeComponent } from '../../../../components/ui/badge/badge.component';

@Component({
  selector: 'app-hero',
  standalone: true,
  imports: [RouterLink, ButtonComponent, BadgeComponent],
  template: `
    <section class="relative min-h-[90vh] lg:h-[100vh] w-full overflow-hidden flex items-center">
      <div class="max-w-[1200px] mx-auto px-6 w-full grid grid-cols-1 lg:grid-cols-2 gap-12 items-center z-10">

        <!-- Left: copy -->
        <div class="flex flex-col items-start text-left">
          <app-badge variant="info" size="md" class="mb-6">
            CURATED TECH STORE
          </app-badge>

          <h1 class="font-display text-5xl md:text-7xl lg:text-[72px] font-extrabold leading-[1.1] text-white mb-6">
            <span class="block animate-fade-up [animation-delay:100ms]">Elevate</span>
            <span class="block text-transparent bg-clip-text bg-gradient-to-r from-accent-purple to-accent-blue animate-fade-up [animation-delay:200ms]">Your Everyday</span>
          </h1>

          <p class="text-[16px] md:text-lg text-text-secondary max-w-[460px] leading-relaxed mb-10 animate-fade-up [animation-delay:300ms]">
            Discover carefully selected tech products with transparent pricing, real-time stock and a checkout that respects your time.
          </p>

          <div class="flex flex-wrap gap-4 mb-12 animate-fade-up [animation-delay:400ms]">
            <a routerLink="/products" class="contents">
              <app-button variant="primary" size="lg">Explore Collection</app-button>
            </a>
            <a routerLink="/about" class="contents">
              <app-button variant="secondary" size="lg">How It Works</app-button>
            </a>
          </div>

          <!-- Honest service highlights -->
          <ul class="flex flex-wrap items-center gap-x-8 gap-y-3 animate-fade-up [animation-delay:500ms]" aria-label="Store highlights">
            <li class="flex items-center gap-2 text-[13px] text-text-secondary">
              <span class="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true"></span>
              Secure checkout
            </li>
            <li class="flex items-center gap-2 text-[13px] text-text-secondary">
              <span class="w-1.5 h-1.5 rounded-full bg-accent-blue" aria-hidden="true"></span>
              Live stock sync
            </li>
            <li class="flex items-center gap-2 text-[13px] text-text-secondary">
              <span class="w-1.5 h-1.5 rounded-full bg-accent-purple" aria-hidden="true"></span>
              Order tracking
            </li>
            <li class="flex items-center gap-2 text-[13px] text-text-secondary">
              <span class="w-1.5 h-1.5 rounded-full bg-accent-cyan" aria-hidden="true"></span>
              AI shopping assistant
            </li>
          </ul>
        </div>

        <!-- Right: visual card -->
        <div class="relative flex justify-center lg:justify-end animate-fade-up [animation-delay:400ms]">
          <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-accent-purple/20 blur-[80px] rounded-full"></div>

          <div class="relative w-full max-w-[380px] aspect-[4/5] bg-bg-card/80 backdrop-blur-xl border border-border rounded-[32px] p-8 shadow-glow">
            <div class="relative w-full h-full flex flex-col pt-4">
              <img src="/assets/images/hero_smartwatch.png" alt="Smartwatch product visual" class="w-full object-contain mb-8 drop-shadow-2xl" />

              <div class="mt-auto">
                <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-accent-purple mb-2">Safi AI Assistant</p>
                <h3 class="font-display text-xl text-white mb-2">Ask before you buy</h3>
                <p class="text-sm text-text-secondary leading-relaxed">
                  Get grounded answers about products, prices, stock, shipping and returns in English or Arabic.
                </p>
              </div>
            </div>

            <div class="absolute -top-4 -right-4 bg-gradient-to-tr from-accent-purple to-accent-blue px-4 py-2 rounded-xl border border-border shadow-glow">
              <span class="font-display text-sm font-bold text-white">Live catalog</span>
            </div>

            <div class="absolute top-12 -left-6 bg-bg-card/95 backdrop-blur-md px-3 py-1.5 rounded-lg text-[11px] font-bold text-accent-cyan border border-white/10">
              EN / AR
            </div>

            <div class="absolute bottom-12 -right-6 bg-bg-card/95 backdrop-blur-md px-3 py-1.5 rounded-lg text-[11px] font-bold text-success border border-white/10">
              Real-time stock
            </div>
          </div>
        </div>

      </div>

      <!-- Scroll indicator -->
      <div class="hidden md:flex absolute bottom-8 left-1/2 -translate-x-1/2 flex-col items-center gap-3" aria-hidden="true">
        <span class="text-[10px] text-text-secondary/50 tracking-[0.3em] font-medium uppercase">Scroll</span>
        <div class="w-px h-12 bg-gradient-to-b from-accent-purple to-transparent"></div>
      </div>
    </section>
  `,
  styles: [`:host { display: block; }`],
})
export class HeroComponent {}
