import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProductDetailComponent } from './product-detail';
import { ProductService, Product, normalizeProduct } from '../../services/product';
import { CartService } from '../../services/cart';
import { NotificationService } from '../../services/notification.service';
import { AuthService } from '../../services/auth.service';
import { WishlistService } from '../../services/wishlist.service';
import { ReviewClient, ProductDto } from '../../api-client/api-client';

const dto: ProductDto = {
  id: 1,
  title: 'Aurora Headphones',
  description: 'Noise cancelling over-ear headphones',
  sku: 'AUR-1',
  brand: 'SafiTech',
  price: 100,
  comparePrice: 120,
  stock: 10,
  categoryId: 1,
  categoryName: 'Electronics',
  imageUrl: 'https://cdn.example/a.jpg',
  images: ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'],
  rating: 4,
  reviewCount: 2,
  isNew: true,
  isSale: true,
  inStock: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  variants: [
    { id: 11, name: 'Black', sku: 'AUR-1-BLK', price: 100, stock: 3 },
    { id: 12, name: 'White', sku: 'AUR-1-WHT', price: 110, stock: 0 },
  ],
} as ProductDto;

describe('ProductDetailComponent', () => {
  let component: ProductDetailComponent;
  let fixture: ComponentFixture<ProductDetailComponent>;
  let productService: jasmine.SpyObj<ProductService>;
  let cartService: jasmine.SpyObj<CartService>;
  let notificationService: jasmine.SpyObj<NotificationService>;
  let router: Router;
  let authService: jasmine.SpyObj<AuthService>;
  let wishlistService: jasmine.SpyObj<WishlistService>;
  let reviewClient: jasmine.SpyObj<ReviewClient>;
  let routeParamId: string | null;

  beforeEach(async () => {
    routeParamId = '1';
    productService = jasmine.createSpyObj('ProductService', ['getProductById']);
    cartService = jasmine.createSpyObj('CartService', ['addToCart', 'openCart']);
    notificationService = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError', 'showWarning']);
    authService = jasmine.createSpyObj('AuthService', ['isLoggedIn'], { currentUser$: of(null) });
    wishlistService = jasmine.createSpyObj('WishlistService', ['isInWishlist', 'toggleWishlist']);
    reviewClient = jasmine.createSpyObj('ReviewClient', ['getByProduct', 'getProductSummary', 'add']);

    productService.getProductById.and.returnValue(of({ success: true, data: dto }));
    cartService.addToCart.and.returnValue(of(true));
    wishlistService.isInWishlist.and.returnValue(false);
    wishlistService.toggleWishlist.and.returnValue(of(true));
    reviewClient.getByProduct.and.returnValue(of({ success: true, data: [] }));
    reviewClient.getProductSummary.and.returnValue(
      of({ success: true, data: { productId: 1, averageRating: 4.5, totalReviews: 2 } })
    );
    authService.isLoggedIn.and.returnValue(true);

    await TestBed.configureTestingModule({
      imports: [ProductDetailComponent],
      providers: [
        provideRouter([]),
        { provide: ProductService, useValue: productService },
        { provide: CartService, useValue: cartService },
        { provide: NotificationService, useValue: notificationService },
        { provide: AuthService, useValue: authService },
        { provide: WishlistService, useValue: wishlistService },
        { provide: ReviewClient, useValue: reviewClient },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ id: '1' })), snapshot: { paramMap: convertToParamMap({ id: '1' }) } },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ProductDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates and loads the product from the route id', () => {
    expect(component).toBeTruthy();
    expect(productService.getProductById).toHaveBeenCalledWith(1);
    expect(component.product?.title).toBe('Aurora Headphones');
    expect(component.loading).toBe(false);
    expect(component.error).toBe('');
  });

  it('loads reviews and summary for the product', () => {
    expect(reviewClient.getByProduct).toHaveBeenCalledWith(1);
    expect(reviewClient.getProductSummary).toHaveBeenCalledWith(1);
    expect(component.averageRating).toBe(4.5);
    expect(component.reviewCount).toBe(2);
  });

  it('exposes gallery images and switches the selected image', () => {
    expect(component.images.length).toBe(2);
    component.selectImage(1);
    expect(component.currentImage).toBe('https://cdn.example/b.jpg');
  });

  it('switches price and stock when a variant is selected', () => {
    expect(component.currentPrice).toBe(100);
    const black = component.product!.variants[0];
    component.selectVariant(black);
    expect(component.currentPrice).toBe(100);
    expect(component.availableStock).toBe(3);
    expect(component.currentSku).toBe('AUR-1-BLK');

    // Selecting again clears the variant
    component.selectVariant(black);
    expect(component.activeVariant).toBeNull();
    expect(component.availableStock).toBe(10);
  });

  it('ignores out-of-stock variants', () => {
    const white = component.product!.variants[1];
    component.selectVariant(white);
    expect(component.activeVariant).toBeNull();
  });

  it('shows the product load error state', () => {
    productService.getProductById.and.returnValue(throwError(() => new Error('Not found')));
    const freshFixture = TestBed.createComponent(ProductDetailComponent);
    freshFixture.detectChanges();
    expect(freshFixture.componentInstance.error).toContain('could not load');
    expect(freshFixture.componentInstance.loading).toBe(false);
    expect(freshFixture.componentInstance.product).toBeNull();
  });

  it('updates quantity within stock bounds', () => {
    component.product = normalizeProduct(dto);
    component.quantity = 1;
    component.selectVariant(component.product.variants[0]); // stock 3

    component.updateQuantity(1);
    expect(component.quantity).toBe(2);
    component.updateQuantity(1);
    component.updateQuantity(1);
    expect(component.quantity).toBe(3);
    component.updateQuantity(-1);
    expect(component.quantity).toBe(2);
    // A decrement that would drop below 1 is ignored rather than clamped silently.
    component.updateQuantity(-5);
    expect(component.quantity).toBe(2);
  });

  it('adds the selected quantity to the cart and opens the drawer', () => {
    component.quantity = 2;
    component.addToCart();
    expect(cartService.addToCart).toHaveBeenCalledWith(component.product!, 2);
    expect(cartService.openCart).toHaveBeenCalled();
    expect(component.quantity).toBe(1);
  });

  it('does not add to cart when the product is out of stock', () => {
    component.product = normalizeProduct({ ...dto, stock: 0, inStock: false });
    component.addToCart();
    expect(cartService.addToCart).not.toHaveBeenCalled();
  });

  it('delegates wishlist toggling to the wishlist service', () => {
    component.toggleWishlist();
    expect(wishlistService.toggleWishlist).toHaveBeenCalled();
  });

  it('asks guests to log in before reviewing', () => {
    authService.isLoggedIn.and.returnValue(false);
    component.newReview.comment = 'Great!';
    component.submitReview();
    expect(notificationService.showWarning).toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login'], { queryParams: { returnUrl: '/products/1' } });
    expect(reviewClient.add).not.toHaveBeenCalled();
  });

  it('computes the discount percentage from compare price', () => {
    const p = normalizeProduct(dto);
    expect(p.comparePrice).toBe(120);
    // compare 120, price 100 => 17% (rounded)
    component.product = p;
    component.selectedVariant = null;
    expect(component.discountPercentage).toBe(17);
  });
});
