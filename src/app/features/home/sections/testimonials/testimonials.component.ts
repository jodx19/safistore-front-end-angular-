import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevealDirective } from '../../../../shared/directives/reveal.directive';

@Component({
  selector: 'app-testimonials',
  standalone: true,
  imports: [RevealDirective, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="py-24 px-6 overflow-hidden">
      <div class="max-w-[1200px] mx-auto">

        <div class="mb-16 text-center">
          <span appReveal class="block text-[11px] font-semibold text-brand-blue tracking-[0.3em] uppercase mb-4">
            HOW IT WORKS
          </span>
          <h2 [appReveal]="0.1" class="font-display text-4xl md:text-5xl font-extrabold text-white">
            Shopping, simplified
          </h2>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
          @for (step of steps; track step.title; let i = $index) {
            <div
              [appReveal]="i * 0.1"
              class="relative p-8 bg-brand-dark/50 border border-white/5 rounded-[24px] hover:border-brand-blue/20 hover:-translate-y-1 transition-all duration-300">
              <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-accent-purple to-accent-blue flex items-center justify-center text-white font-bold mb-6">
                {{ i + 1 }}
              </div>
              <h3 class="text-white font-bold text-lg mb-3">{{ step.title }}</h3>
              <p class="text-sm text-text-secondary leading-relaxed">{{ step.text }}</p>
            </div>
          }
        </div>

        <div class="mt-12 text-center">
          <a routerLink="/products" class="btn-primary inline-flex">Start shopping</a>
        </div>

      </div>
    </section>
  `,
})
export class TestimonialsComponent {
  steps = [
    {
      title: 'Browse and compare',
      text: 'Filter by category, brand, price and availability. Every listing comes straight from the live catalog.',
    },
    {
      title: 'Checkout with confidence',
      text: 'Apply a coupon, review shipping and tax, and place your order. Totals are recalculated on the server.',
    },
    {
      title: 'Track to your door',
      text: 'Follow your order status from your account, view itemized totals, and cancel while it is still pending or processing.',
    },
  ];
}
