import { Component, HostListener, inject } from '@angular/core';
import { AsyncPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { CartService } from '../../../services/cart';
import { AuthService } from '../../../services/auth.service';
import { WishlistService } from '../../../services/wishlist.service';
import { BellNotificationService } from '../../../services/bell-notification.service';
import { map } from 'rxjs/operators';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [AsyncPipe, DatePipe, FormsModule, RouterModule],
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.css']
})
export class NavbarComponent {
  private cartService = inject(CartService);
  private authService = inject(AuthService);
  private wishlistService = inject(WishlistService);
  private router = inject(Router);
  bellNotificationService = inject(BellNotificationService);

  isScrolled = false;
  isMenuOpen = false;
  showNotifications = false;
  searchOpen = false;
  searchQuery = '';

  cartCount$ = this.cartService.cartCount$;
  currentUser$ = this.authService.currentUser$;
  wishlistCount$ = this.wishlistService.wishlistItems$.pipe(
    map(items => items.length)
  );

  get isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  @HostListener('window:scroll', [])
  onWindowScroll() {
    this.isScrolled = window.scrollY > 20;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.searchOpen = false;
    this.showNotifications = false;
  }

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    document.body.style.overflow = this.isMenuOpen ? 'hidden' : '';
  }

  closeMenu() {
    if (this.isMenuOpen) {
      this.isMenuOpen = false;
      document.body.style.overflow = '';
    }
  }

  toggleSearch() {
    this.searchOpen = !this.searchOpen;
    if (this.searchOpen) {
      this.showNotifications = false;
    }
  }

  submitSearch() {
    const q = this.searchQuery.trim();
    if (!q) return;
    this.searchOpen = false;
    this.closeMenu();
    this.router.navigate(['/search'], { queryParams: { q } });
  }

  openCart(event?: Event) {
    event?.preventDefault();
    this.showNotifications = false;
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/auth/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.cartService.openCart();
  }

  toggleNotifications() {
    this.showNotifications = !this.showNotifications;
  }

  closeNotifications() {
    this.showNotifications = false;
  }

  markAllRead() {
    this.bellNotificationService.markAllAsRead();
  }

  @HostListener('document:click', ['$event'])
  onDocClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.notification-container')) {
      this.showNotifications = false;
    }
  }

  logout() {
    this.authService.logout();
  }
}
