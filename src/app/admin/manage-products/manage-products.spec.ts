import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ManageProductsComponent } from './manage-products';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { ProductClient, ProductDto } from '../../api-client/api-client';

const categories = [
  { id: 1, name: 'Electronics' },
  { id: 2, name: 'Home' },
];

const product: ProductDto = {
  id: 5,
  title: 'Aurora Headphones',
  description: 'Noise cancelling',
  sku: 'AUR-1',
  brand: 'SafiTech',
  price: 199.5,
  comparePrice: 249,
  stock: 4,
  categoryId: 1,
  categoryName: 'Electronics',
  imageUrl: 'https://cdn.example/a.jpg',
  images: ['https://cdn.example/a.jpg'],
  rating: 4.5,
  reviewCount: 12,
  isNew: true,
  isSale: true,
  inStock: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  variants: [],
} as ProductDto;

describe('ManageProductsComponent', () => {
  let component: ManageProductsComponent;
  let fixture: ComponentFixture<ManageProductsComponent>;
  let authService: jasmine.SpyObj<AuthService>;
  let productClient: jasmine.SpyObj<ProductClient>;
  let notification: jasmine.SpyObj<NotificationService>;
  let router: Router;

  beforeEach(async () => {
    authService = jasmine.createSpyObj('AuthService', ['isAdmin'], { currentUser$: of(null) });
    authService.isAdmin.and.returnValue(true);
    productClient = jasmine.createSpyObj('ProductClient', ['getCategories', 'getAll', 'create', 'update', 'delete']);
    productClient.getCategories.and.returnValue(of({ success: true, data: categories } as any));
    productClient.getAll.and.returnValue(
      of({ success: true, data: { products: [product], pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 } } } as any)
    );
    productClient.create.and.returnValue(of({ success: true, data: product } as any));
    productClient.update.and.returnValue(of({ success: true, data: product } as any));
    productClient.delete.and.returnValue(of({ success: true, data: true } as any));
    notification = jasmine.createSpyObj('NotificationService', ['showSuccess', 'showError']);

    await TestBed.configureTestingModule({
      imports: [ManageProductsComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: ProductClient, useValue: productClient },
        { provide: NotificationService, useValue: notification },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(ManageProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function validForm(): void {
    component.newProduct = {
      title: 'New Speaker',
      description: 'Portable speaker',
      price: 59.99,
      stock: 8,
      categoryId: 2,
      sku: 'SPK-1',
      brand: 'SafiTech',
      imageUrl: 'https://cdn.example/s.jpg',
    };
  }

  it('loads products and real categories on init', () => {
    expect(component).toBeTruthy();
    expect(productClient.getCategories).toHaveBeenCalled();
    expect(component.categories).toEqual(categories);
    expect(component.newProduct.categoryId).toBe(1);
    expect(productClient.getAll).toHaveBeenCalledWith({ page: 1, pageSize: 100, sort: 'newest' });
    expect(component.products.length).toBe(1);
    expect(component.loading).toBeFalse();
  });

  it('does not save when validation fails', () => {
    component.toggleForm();
    validForm();
    component.newProduct.title = '  ';
    component.save();
    expect(component.error).toBe('Product name is required.');
    expect(productClient.create).not.toHaveBeenCalled();

    validForm();
    component.newProduct.price = 0;
    component.save();
    expect(component.error).toContain('Price');
    expect(productClient.create).not.toHaveBeenCalled();

    validForm();
    component.newProduct.comparePrice = 40;
    component.save();
    expect(component.error).toContain('Compare-at');
    expect(productClient.create).not.toHaveBeenCalled();

    validForm();
    component.newProduct.description = '   ';
    component.save();
    expect(component.error).toContain('Description');
    expect(productClient.create).not.toHaveBeenCalled();
  });

  it('creates a product with a trimmed, typed payload', () => {
    component.toggleForm();
    validForm();
    component.newProduct.title = '  New Speaker  ';
    component.newProduct.stock = 8.9;

    component.save();

    expect(productClient.create).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'New Speaker',
        description: 'Portable speaker',
        price: 59.99,
        stock: 8,
        categoryId: 2,
        sku: 'SPK-1',
        brand: 'SafiTech',
        imageUrl: 'https://cdn.example/s.jpg',
      })
    );
    expect(notification.showSuccess).toHaveBeenCalled();
    expect(component.showForm).toBeFalse();
    expect(component.saving).toBeFalse();
  });

  it('surfaces the first server validation error', () => {
    component.toggleForm();
    validForm();
    productClient.create.and.returnValue(
      throwError(() => ({
        error: { success: false, error: { code: 'VALIDATION_ERROR', errors: { Sku: ['SKU already exists.'] } } },
      }))
    );
    component.save();
    expect(component.error).toBe('SKU already exists.');
    expect(component.saving).toBeFalse();
  });

  it('edits an existing product and calls update', () => {
    component.editProduct(product);
    expect(component.showForm).toBeTrue();
    expect(component.editingProduct?.id).toBe(5);
    expect(component.newProduct.title).toBe('Aurora Headphones');
    expect(component.newProduct.sku).toBe('AUR-1');

    component.newProduct.price = 180;
    component.save();

    expect(productClient.update).toHaveBeenCalledWith(5, jasmine.objectContaining({ title: 'Aurora Headphones', price: 180 }));
    expect(component.editingProduct).toBeNull();
    expect(component.showForm).toBeFalse();
  });

  it('cancels an edit and resets the form', () => {
    component.editProduct(product);
    component.cancelEdit();
    expect(component.editingProduct).toBeNull();
    expect(component.showForm).toBeFalse();
    expect(component.newProduct.title).toBe('');
    expect(component.newProduct.categoryId).toBe(1);
  });

  it('deletes a product after confirmation', () => {
    spyOn(window, 'confirm').and.returnValue(true);
    component.deleteProduct(product);
    expect(productClient.delete).toHaveBeenCalledWith(5);
    expect(component.products.length).toBe(0);
    expect(notification.showSuccess).toHaveBeenCalledWith('Product deleted.');
  });

  it('does not delete when confirmation is declined', () => {
    spyOn(window, 'confirm').and.returnValue(false);
    component.deleteProduct(product);
    expect(productClient.delete).not.toHaveBeenCalled();
  });

  it('redirects non-admins to the storefront', () => {
    authService.isAdmin.and.returnValue(false);
    const fresh = TestBed.createComponent(ManageProductsComponent);
    fresh.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith(['/products']);
  });
});
