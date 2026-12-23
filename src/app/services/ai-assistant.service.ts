import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { AiClient, AiSource } from '../api-client/api-client';

export interface AiMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  source?: AiSource;
  language?: 'en' | 'ar';
  timestamp: Date;
  suggestedQuestions?: string[];
  isError?: boolean;
}

const ARABIC_REGEX = /[\u0600-\u06FF]/;

const STARTER_QUESTIONS: Record<'en' | 'ar', string[]> = {
  en: [
    'What products do you recommend?',
    'What is your return policy?',
    'How long does shipping take?',
  ],
  ar: [
    'ما هي المنتجات التي توصي بها؟',
    'ما هي سياسة الاسترجاع؟',
    'كم يستغرق الشحن؟',
  ],
};

/**
 * Storefront AI assistant state.
 * Talks to `POST /api/v1/ai/chat`; the backend decides whether the reply is
 * grounded in a store snapshot + LLM (`ai`), database-only (`database`), or a
 * curated guide (`guide`). The UI surfaces that source on every answer.
 */
@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private nextId = 1;

  private messagesSubject = new BehaviorSubject<AiMessage[]>([]);
  readonly messages$ = this.messagesSubject.asObservable();

  private loadingSubject = new BehaviorSubject<boolean>(false);
  readonly loading$ = this.loadingSubject.asObservable();

  private errorSubject = new BehaviorSubject<string | null>(null);
  readonly error$ = this.errorSubject.asObservable();

  private openSubject = new BehaviorSubject<boolean>(false);
  readonly isOpen$ = this.openSubject.asObservable();

  private languageSubject = new BehaviorSubject<'en' | 'ar'>('en');
  readonly language$ = this.languageSubject.asObservable();

  constructor(private aiClient: AiClient) {}

  get messages(): AiMessage[] {
    return this.messagesSubject.value;
  }

  get isOpen(): boolean {
    return this.openSubject.value;
  }

  get isLoading(): boolean {
    return this.loadingSubject.value;
  }

  get language(): 'en' | 'ar' {
    return this.languageSubject.value;
  }

  get starterQuestions(): string[] {
    return STARTER_QUESTIONS[this.languageSubject.value];
  }

  open(): void {
    this.openSubject.next(true);
  }

  close(): void {
    this.openSubject.next(false);
  }

  toggle(): void {
    this.openSubject.next(!this.openSubject.value);
  }

  detectLanguage(text: string): 'en' | 'ar' {
    return ARABIC_REGEX.test(text) ? 'ar' : 'en';
  }

  send(text: string, languageOverride?: 'en' | 'ar'): void {
    const message = (text ?? '').trim();
    if (!message || this.loadingSubject.value) return;

    const language = languageOverride ?? this.detectLanguage(message);
    this.languageSubject.next(language);
    this.errorSubject.next(null);

    this.pushMessage({ role: 'user', text: message, language });
    this.loadingSubject.next(true);

    this.aiClient.chat({ message, language }).subscribe({
      next: (res) => {
        this.loadingSubject.next(false);
        const data = res?.data;
        if (!res?.success || !data?.reply) {
          this.pushMessage({
            role: 'assistant',
            text: this.fallbackText(language),
            source: 'guide',
            language,
            isError: true,
          });
          return;
        }
        const replyLang: 'en' | 'ar' = data.language === 'ar' ? 'ar' : 'en';
        this.languageSubject.next(replyLang);
        this.pushMessage({
          role: 'assistant',
          text: data.reply,
          source: data.source ?? 'guide',
          language: replyLang,
          suggestedQuestions: data.suggestedQuestions ?? [],
        });
      },
      error: () => {
        this.loadingSubject.next(false);
        const fallback = this.fallbackText(language);
        this.errorSubject.next(fallback);
        this.pushMessage({
          role: 'assistant',
          text: fallback,
          source: 'guide',
          language,
          isError: true,
        });
      },
    });
  }

  private pushMessage(partial: Omit<AiMessage, 'id' | 'timestamp'>): void {
    const msg: AiMessage = { ...partial, id: this.nextId++, timestamp: new Date() };
    this.messagesSubject.next([...this.messagesSubject.value, msg]);
  }

  private fallbackText(language: 'en' | 'ar'): string {
    return language === 'ar'
      ? 'المساعد الذكي غير متاح حالياً. يمكنك تصفح المنتجات أو زيارة صفحة الأسئلة الشائعة، وسنعيد المحاولة قريباً.'
      : 'The AI assistant is temporarily unavailable. You can keep browsing products and try again shortly.';
  }

  reset(): void {
    this.messagesSubject.next([]);
    this.errorSubject.next(null);
    this.loadingSubject.next(false);
    this.nextId = 1;
  }
}
