import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AdminLayoutComponent } from '../admin-layout/admin-layout';

interface PlatformFact {
  label: string;
  value: string;
  hint: string;
}

/**
 * Settings overview. Store configuration (tax, shipping rates, currency) is
 * defined server-side in PricingOptions and is intentionally not editable from
 * this build, so every control here is read-only and clearly labelled.
 */
@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [CommonModule, RouterModule, AdminLayoutComponent],
  templateUrl: './admin-settings.html',
  styleUrls: ['./admin-settings.css'],
})
export class AdminSettingsComponent {
  readonly pricingFacts: PlatformFact[] = [
    { label: 'Currency', value: 'USD ($)', hint: 'All catalog prices, totals and order snapshots are stored in USD.' },
    { label: 'Tax rate', value: '10%', hint: 'Applied to the subtotal after any coupon discount.' },
    { label: 'Standard shipping', value: '$10.00', hint: '3–5 business days (estimate shown after checkout).' },
    { label: 'Express shipping', value: '$15.00', hint: '1–2 business days (estimate shown after checkout).' },
  ];

  readonly paymentMethods: PlatformFact[] = [
    { label: 'Cash on delivery', value: 'Available', hint: 'Customer pays in cash when the order arrives.' },
    { label: 'Card on delivery', value: 'Available', hint: 'Customer pays by card on the delivery device.' },
    { label: 'Online card gateway', value: 'Not connected', hint: 'No online payment provider is integrated in this build.' },
  ];

  readonly orderLifecycle: string[] = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

  readonly couponNotes: string[] = [
    'Percentage or fixed-amount coupons with optional minimum order value.',
    'Each coupon can have a usage limit and an expiry date.',
    'Coupons are managed under Coupons and validated at checkout — the server always recalculates totals.',
  ];
}
