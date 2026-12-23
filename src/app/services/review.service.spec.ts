import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ReviewService } from './review.service';
import { ReviewClient, ReviewDto } from '../api-client/api-client';

const review: ReviewDto = {
  id: 5,
  userId: 2,
  productId: 1,
  productName: 'Headphones',
  userName: 'Sara',
  rating: 5,
  comment: 'Great sound',
  createdAt: '2026-01-01T00:00:00Z',
  isVerifiedPurchase: true,
};

describe('ReviewService', () => {
  let service: ReviewService;
  let client: jasmine.SpyObj<ReviewClient>;

  beforeEach(() => {
    client = jasmine.createSpyObj('ReviewClient', [
      'getByProduct',
      'add',
      'update',
      'delete',
      'getProductSummary',
      'getMyReviews',
    ]);
    TestBed.configureTestingModule({
      providers: [ReviewService, { provide: ReviewClient, useValue: client }],
    });
    service = TestBed.inject(ReviewService);
  });

  it('maps product reviews from the API envelope', () => {
    client.getByProduct.and.returnValue(of({ success: true, data: [review] }));
    let result: ReviewDto[] = [];
    service.getReviews(1).subscribe(r => (result = r));
    expect(client.getByProduct).toHaveBeenCalledWith(1);
    expect(result).toEqual([review]);
  });

  it('returns the created review', () => {
    client.add.and.returnValue(of({ success: true, data: review }));
    let result: ReviewDto | undefined;
    service.addReview({ productId: 1, rating: 5, comment: 'Great sound' }).subscribe(r => (result = r));
    expect(result).toEqual(review);
  });

  it('surfaces a nested backend error message when adding fails', () => {
    client.add.and.returnValue(
      throwError(() => ({
        error: { error: { code: 'CONFLICT', message: 'You already reviewed this product.' } },
      }))
    );
    let message = '';
    service.addReview({ productId: 1, rating: 4, comment: 'x' }).subscribe({
      error: err => (message = err.message),
    });
    expect(message).toBe('You already reviewed this product.');
  });

  it('reads ProblemDetails messages', () => {
    client.getByProduct.and.returnValue(throwError(() => ({ error: { detail: 'Product was not found.' } })));
    let message = '';
    service.getReviews(99).subscribe({ error: err => (message = err.message) });
    expect(message).toBe('Product was not found.');
  });

  it('throws when the API succeeds without data on add', () => {
    client.add.and.returnValue(of({ success: true, data: null as any, message: 'Not allowed' }));
    let message = '';
    service.addReview({ productId: 1, rating: 4, comment: 'x' }).subscribe({ error: err => (message = err.message) });
    expect(message).toBe('Not allowed');
  });

  it('falls back to zero for the product summary on error', () => {
    client.getProductSummary.and.returnValue(throwError(() => new Error('down')));
    let rating = -1;
    service.getAverageRating(1).subscribe(r => (rating = r));
    expect(rating).toBe(0);
  });

  it('maps the product summary', () => {
    client.getProductSummary.and.returnValue(
      of({ success: true, data: { productId: 1, averageRating: 4.5, totalReviews: 8 } })
    );
    let summary: { averageRating: number; totalReviews: number } | undefined;
    service.getProductSummary(1).subscribe(s => (summary = s));
    expect(summary).toEqual({ averageRating: 4.5, totalReviews: 8 });
  });

  it('deletes a review', () => {
    client.delete.and.returnValue(of({ success: true, data: true }));
    let completed = false;
    service.deleteReview(5).subscribe({ complete: () => (completed = true) });
    expect(client.delete).toHaveBeenCalledWith(5);
    expect(completed).toBe(true);
  });
});
