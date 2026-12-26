import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { OrderClient, CreateOrderDto, OrderDto, OrderLineDto, normalizeOrderStatus } from '../api-client/api-client';

export interface OrderLine {
  productId: number;
  productName: string;
  imageUrl?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  /** Backward-compatible aliases */
  title?: string;
  price?: number;
  image?: string;
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled' | string;

/** Order view-model used by the account pages. */
export interface Order {
  id: number;
  userId: number;
  customerName?: string | null;
  customerEmail?: string | null;
  items: OrderLine[];
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  shippingAmount: number;
  totalAmount: number;
  /** Legacy alias for totalAmount */
  totalPrice?: number;
  total?: number;
  couponCode?: string | null;
  shippingMethod?: string | null;
  paymentMethod?: string | null;
  trackingNumber?: string | null;
  status: OrderStatus;
  shippingAddress: string;
  city?: string;
  country?: string;
  postalCode?: string;
  createdAt: string;
  updatedAt?: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
}

export function mapOrder(dto: OrderDto): Order {
  const items: OrderLine[] = (dto.items ?? []).map((line: OrderLineDto) => ({
    productId: line.productId,
    productName: line.productName,
    imageUrl: line.imageUrl,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    totalPrice: line.totalPrice,
    title: line.productName,
    price: line.unitPrice,
    image: line.imageUrl ?? undefined,
  }));
  const totalAmount = Number(dto.totalAmount ?? dto.total ?? 0);
  return {
    id: dto.id,
    userId: dto.userId,
    customerName: dto.customerName,
    customerEmail: dto.customerEmail,
    items,
    subtotalAmount: Number(dto.subtotalAmount ?? 0),
    discountAmount: Number(dto.discountAmount ?? 0),
    taxAmount: Number(dto.taxAmount ?? 0),
    shippingAmount: Number(dto.shippingAmount ?? 0),
    totalAmount,
    totalPrice: totalAmount,
    total: totalAmount,
    couponCode: dto.couponCode,
    shippingMethod: dto.shippingMethod,
    paymentMethod: dto.paymentMethod,
    trackingNumber: dto.trackingNumber,
    status: normalizeOrderStatus(dto.status) || 'Pending',
    shippingAddress: dto.shippingAddress,
    city: dto.city,
    country: dto.country,
    postalCode: dto.postalCode,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    shippedAt: dto.shippedAt,
    deliveredAt: dto.deliveredAt,
  };
}

@Injectable({
  providedIn: 'root',
})
export class OrderService {
  constructor(private orderClient: OrderClient) { }

  private handleError(error: any): Observable<never> {
    const message =
      error?.error?.error?.message ??
      error?.error?.message ??
      error?.message ??
      'Failed to process order';
    return throwError(() => new Error(message));
  }

  /** Creates an order — returns the new order ID from the backend. */
  createOrder(request: CreateOrderDto): Observable<number> {
    return this.orderClient.checkout(request).pipe(
      map(res => res.data),
      catchError(err => this.handleError(err))
    );
  }

  getOrderById(id: number): Observable<Order> {
    return this.orderClient.getById(id).pipe(
      map(res => mapOrder(res.data)),
      catchError(err => this.handleError(err))
    );
  }

  getMyOrders(): Observable<Order[]> {
    return this.orderClient.getMyOrders().pipe(
      map(res => (res.data ?? []).map(mapOrder)),
      catchError(err => this.handleError(err))
    );
  }

  cancelOrder(id: number): Observable<Order> {
    return this.orderClient.cancelMyOrder(id).pipe(
      map(res => mapOrder(res.data)),
      catchError(err => this.handleError(err))
    );
  }
}
