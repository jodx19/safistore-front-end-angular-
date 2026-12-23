import { Component } from '@angular/core';
import { RevealDirective } from '../../../../shared/directives/reveal.directive';

@Component({
  selector: 'app-metrics',
  standalone: true,
  imports: [RevealDirective],
  template: `
    <section class="py-20 bg-brand-dark/30 border-y border-brand-border relative overflow-hidden">
      <div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-[300px] bg-brand-blue/5 blur-[120px] pointer-events-none"></div>

      <div appReveal class="max-w-[1200px] mx-auto px-6 relative z-10">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">

          <div class="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
            <div class="w-10 h-10 rounded-xl bg-accent-purple/15 border border-accent-purple/25 flex items-center justify-center mb-5">
              <svg class="w-5 h-5 text-accent-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h3 class="text-white font-bold text-lg mb-2">Server-verified checkout</h3>
            <p class="text-sm text-text-secondary leading-relaxed">Prices, discounts and stock are validated on the server before an order is created.</p>
          </div>

          <div class="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
            <div class="w-10 h-10 rounded-xl bg-accent-blue/15 border border-accent-blue/25 flex items-center justify-center mb-5">
              <svg class="w-5 h-5 text-accent-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </div>
            <h3 class="text-white font-bold text-lg mb-2">Accurate stock</h3>
            <p class="text-sm text-text-secondary leading-relaxed">Inventory is reserved transactionally at checkout, so what you see is what is available.</p>
          </div>

          <div class="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
            <div class="w-10 h-10 rounded-xl bg-success/15 border border-success/25 flex items-center justify-center mb-5">
              <svg class="w-5 h-5 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM13 17V5h4l3 4v8h-2" />
              </svg>
            </div>
            <h3 class="text-white font-bold text-lg mb-2">Order tracking</h3>
            <p class="text-sm text-text-secondary leading-relaxed">Follow every order from Pending to Delivered, with the option to cancel before it ships.</p>
          </div>

          <div class="rounded-2xl border border-white/5 bg-white/[0.02] p-6">
            <div class="w-10 h-10 rounded-xl bg-accent-cyan/15 border border-accent-cyan/25 flex items-center justify-center mb-5">
              <svg class="w-5 h-5 text-accent-cyan" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M21 12a9 9 0 01-13.5 7.8L3 21l1.2-4.5A9 9 0 1121 12z" />
              </svg>
            </div>
            <h3 class="text-white font-bold text-lg mb-2">Bilingual AI help</h3>
            <p class="text-sm text-text-secondary leading-relaxed">Ask about products, policies and orders in English or Arabic, with the answer source always shown.</p>
          </div>

        </div>
      </div>
    </section>
  `,
})
export class MetricsComponent {}
