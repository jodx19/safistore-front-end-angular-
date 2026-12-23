import { TestBed } from '@angular/core/testing';
import { of, throwError, Subject } from 'rxjs';
import { AiAssistantService, AiMessage } from './ai-assistant.service';
import { AiChatResponseDto, AiClient } from '../api-client/api-client';

describe('AiAssistantService', () => {
  let service: AiAssistantService;
  let aiClient: jasmine.SpyObj<AiClient>;

  beforeEach(() => {
    aiClient = jasmine.createSpyObj('AiClient', ['chat', 'diagnostics']);
    TestBed.configureTestingModule({
      providers: [AiAssistantService, { provide: AiClient, useValue: aiClient }],
    });
    service = TestBed.inject(AiAssistantService);
  });

  it('starts closed, idle and with English starter questions', () => {
    expect(service.isOpen).toBe(false);
    expect(service.isLoading).toBe(false);
    expect(service.language).toBe('en');
    expect(service.messages).toEqual([]);
    expect(service.starterQuestions.length).toBeGreaterThan(0);
    expect(service.starterQuestions[0]).toContain('products');
  });

  it('opens, closes and toggles the panel', () => {
    service.open();
    expect(service.isOpen).toBe(true);
    service.toggle();
    expect(service.isOpen).toBe(false);
    service.toggle();
    expect(service.isOpen).toBe(true);
    service.close();
    expect(service.isOpen).toBe(false);
  });

  it('detects Arabic and English messages', () => {
    expect(service.detectLanguage('ما هي المنتجات المتوفرة؟')).toBe('ar');
    expect(service.detectLanguage('Do you have headphones?')).toBe('en');
    expect(service.detectLanguage('iPhone 15 price')).toBe('en');
  });

  it('ignores blank messages and does not call the API', () => {
    service.send('   ');
    expect(aiClient.chat).not.toHaveBeenCalled();
    expect(service.messages.length).toBe(0);
  });

  it('sends the message, maps an AI-grounded reply and exposes its source', () => {
    const reply: AiChatResponseDto = {
      reply: 'The Aurora Headphones are in stock for $199.50.',
      source: 'ai',
      language: 'en',
      provider: 'OpenAI',
      model: 'gpt-4o-mini',
      grounded: true,
      timestamp: '2026-01-01T00:00:00Z',
      suggestedQuestions: ['How long is shipping?'],
    };
    aiClient.chat.and.returnValue(of({ success: true, data: reply }));

    service.send('Recommend headphones');

    expect(aiClient.chat).toHaveBeenCalledWith({ message: 'Recommend headphones', language: 'en' });
    const messages: AiMessage[] = service.messages;
    expect(messages.length).toBe(2);
    expect(messages[0].role).toBe('user');
    expect(messages[0].text).toBe('Recommend headphones');
    expect(messages[1].role).toBe('assistant');
    expect(messages[1].source).toBe('ai');
    expect(messages[1].text).toBe(reply.reply);
    expect(messages[1].suggestedQuestions).toEqual(['How long is shipping?']);
    expect(service.isLoading).toBe(false);
  });

  it('sends Arabic automatically and preserves the reply language', () => {
    aiClient.chat.and.returnValue(
      of({
        success: true,
        data: {
          reply: 'الشحن القياسي يستغرق من 3 إلى 5 أيام عمل.',
          source: 'database',
          language: 'ar',
          provider: 'database',
          grounded: true,
          timestamp: '2026-01-01T00:00:00Z',
          suggestedQuestions: [],
        },
      })
    );

    service.send('كم يستغرق الشحن؟');

    expect(aiClient.chat).toHaveBeenCalledWith({ message: 'كم يستغرق الشحن؟', language: 'ar' });
    expect(service.language).toBe('ar');
    expect(service.starterQuestions[0]).toContain('المنتجات');
    const assistant = service.messages[1];
    expect(assistant.source).toBe('database');
    expect(assistant.language).toBe('ar');
    expect(assistant.isError).toBeFalsy();
  });

  it('allows overriding the language explicitly', () => {
    aiClient.chat.and.returnValue(
      of({
        success: true,
        data: {
          reply: 'Here is the answer in English.',
          source: 'guide',
          language: 'en',
          provider: 'guide',
          grounded: false,
          timestamp: '2026-01-01T00:00:00Z',
          suggestedQuestions: [],
        },
      })
    );
    service.send('سياسة الاسترجاع', 'en');
    expect(aiClient.chat).toHaveBeenCalledWith({ message: 'سياسة الاسترجاع', language: 'en' });
    expect(service.messages[1].source).toBe('guide');
  });

  it('falls back to a guide message when the request errors', () => {
    aiClient.chat.and.returnValue(throwError(() => new Error('network down')));
    service.send('Do you sell laptops?');

    const assistant = service.messages[1];
    expect(assistant.role).toBe('assistant');
    expect(assistant.source).toBe('guide');
    expect(assistant.isError).toBe(true);
    expect(assistant.text).toContain('temporarily unavailable');
    expect(service.isLoading).toBe(false);
    let error: string | null = null;
    service.error$.subscribe(e => (error = e));
    expect(error).toContain('temporarily unavailable');
  });

  it('falls back in Arabic when an Arabic request fails', () => {
    aiClient.chat.and.returnValue(throwError(() => new Error('network down')));
    service.send('هل يوجد شحن سريع؟');

    const assistant = service.messages[1];
    expect(assistant.language).toBe('ar');
    expect(assistant.source).toBe('guide');
    expect(assistant.isError).toBe(true);
    expect(assistant.text).toContain('غير متاح');
  });

  it('produces a guide fallback when the API returns an unsuccessful or empty envelope', () => {
    aiClient.chat.and.returnValue(of({ success: false, data: null as any, message: 'empty' }));
    service.send('Hello');

    const assistant = service.messages[1];
    expect(assistant.source).toBe('guide');
    expect(assistant.isError).toBe(true);
    expect(service.isLoading).toBe(false);
  });

  it('ignores a second send while a request is in flight', () => {
    const pending = new Subject<{ success: boolean; data: AiChatResponseDto }>();
    aiClient.chat.and.returnValue(pending.asObservable());

    service.send('First question');
    expect(service.isLoading).toBe(true);
    service.send('Second question');
    expect(aiClient.chat).toHaveBeenCalledTimes(1);
    expect(service.messages.length).toBe(1);

    pending.next({
      success: true,
      data: {
        reply: 'Done',
        source: 'ai',
        language: 'en',
        provider: 'p',
        grounded: true,
        timestamp: '',
        suggestedQuestions: [],
      },
    });
    pending.complete();

    expect(service.isLoading).toBe(false);
    expect(service.messages.length).toBe(2);
  });

  it('reset() clears messages, errors and loading state', () => {
    aiClient.chat.and.returnValue(throwError(() => new Error('down')));
    service.send('Hello');
    expect(service.messages.length).toBe(2);

    service.reset();

    expect(service.messages).toEqual([]);
    expect(service.isLoading).toBe(false);
    let error: string | null = 'not-null';
    service.error$.subscribe(e => (error = e));
    expect(error).toBeNull();

    // IDs restart from 1 after reset
    aiClient.chat.and.returnValue(
      of({
        success: true,
        data: {
          reply: 'Back online',
          source: 'ai',
          language: 'en',
          provider: 'p',
          grounded: true,
          timestamp: '',
          suggestedQuestions: [],
        },
      })
    );
    service.send('Hello again');
    expect(service.messages[0].id).toBe(1);
    expect(service.messages[1].id).toBe(2);
  });
});
