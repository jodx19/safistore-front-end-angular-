import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './core/components/navbar/navbar.component';
import { FooterComponent } from './core/components/footer/footer.component';
import { NotificationComponent } from './components/notification/notification';
import { CartDrawerComponent } from './components/cart-drawer/cart-drawer';
import { AiAssistantComponent } from './components/ai-assistant/ai-assistant';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    NavbarComponent,
    FooterComponent,
    NotificationComponent,
    CartDrawerComponent,
    AiAssistantComponent,
  ],
  templateUrl: './app.html',
  styleUrls: ['./app.css'],
})
export class AppComponent {
  title = 'SafiStore - Elevate Your Lifestyle';
}
