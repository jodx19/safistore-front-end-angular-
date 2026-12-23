import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-order-success',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './order-success.html',
  styleUrls: ['./order-success.css'],
})
export class OrderSuccessComponent implements OnInit, OnDestroy {
  orderNumber = '';
  orderId: number | null = null;
  customerEmail = '';
  estimatedDelivery = '';
  copied = false;
  showCheck = false;
  confettiParticles: { x: number; y: number; color: string; size: number; rotation: number; speed: number }[] = [];

  private confettiInterval: any;

  constructor(private router: Router, private route: ActivatedRoute) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['orderId'] != null && Number.isFinite(Number(params['orderId']))) {
        this.orderId = Number(params['orderId']);
      }
      this.orderNumber = params['orderNumber'] || (this.orderId ? `ORD-${String(this.orderId).padStart(6, '0')}` : '');
      this.customerEmail = params['email'] || '';
      this.estimatedDelivery = this.buildDeliveryEstimate(params['method']);
    });

    setTimeout(() => (this.showCheck = true), 250);
    this.launchConfetti();
  }

  ngOnDestroy(): void {
    if (this.confettiInterval) clearInterval(this.confettiInterval);
  }

  /** Delivery window based on the delivery speed chosen at checkout. */
  private buildDeliveryEstimate(method?: string): string {
    const express = `${method || ''}`.toLowerCase() === 'express';
    const minDays = express ? 1 : 3;
    const maxDays = express ? 2 : 5;
    const fmt = (days: number) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };
    return `${fmt(minDays)} – ${fmt(maxDays)} (${express ? 'express' : 'standard'} delivery)`;
  }

  launchConfetti(): void {
    const colors = ['#6C4FF6', '#3B82F6', '#22D3EE', '#10B981', '#F59E0B', '#EC4899', '#ffffff'];
    this.confettiParticles = Array.from({ length: 60 }, () => ({
      x: Math.random() * 100,
      y: -10 - Math.random() * 20,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 6 + Math.random() * 10,
      rotation: Math.random() * 360,
      speed: 1 + Math.random() * 2,
    }));

    let tick = 0;
    this.confettiInterval = setInterval(() => {
      tick++;
      this.confettiParticles = this.confettiParticles
        .map(p => ({ ...p, y: p.y + p.speed, rotation: p.rotation + 3 }))
        .filter(p => p.y < 110);

      if (tick > 120 || this.confettiParticles.length === 0) {
        clearInterval(this.confettiInterval);
      }
    }, 30);
  }

  goToTrack(): void {
    if (this.orderId) {
      this.router.navigate(['/track'], { queryParams: { orderId: this.orderId } });
    } else {
      this.router.navigate(['/track']);
    }
  }

  goToOrders(): void {
    this.router.navigate(['/orders']);
  }

  continueShopping(): void {
    this.router.navigate(['/products']);
  }

  copyOrderNumber(): void {
    if (!this.orderNumber) return;
    navigator.clipboard
      ?.writeText(this.orderNumber)
      .then(() => {
        this.copied = true;
        setTimeout(() => (this.copied = false), 1800);
      })
      .catch(() => {
        this.copied = false;
      });
  }
}
