import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { AiAssistantService, AiMessage } from '../../services/ai-assistant.service';
import { AiSource } from '../../api-client/api-client';

@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-assistant.html',
  styleUrls: ['./ai-assistant.css'],
})
export class AiAssistantComponent implements OnInit, OnDestroy {
  @ViewChild('messagesEnd') messagesEnd?: ElementRef<HTMLDivElement>;
  @ViewChild('promptInput') promptInput?: ElementRef<HTMLTextAreaElement>;

  isOpen = false;
  loading = false;
  draft = '';
  messages: AiMessage[] = [];
  starters: string[] = [];

  private destroy$ = new Subject<void>();

  constructor(readonly assistant: AiAssistantService) {}

  ngOnInit(): void {
    this.assistant.isOpen$.pipe(takeUntil(this.destroy$)).subscribe(open => {
      this.isOpen = open;
      if (open) {
        setTimeout(() => this.promptInput?.nativeElement.focus());
        this.scrollToEnd();
      }
    });
    this.assistant.loading$.pipe(takeUntil(this.destroy$)).subscribe(loading => {
      this.loading = loading;
      if (loading) this.scrollToEnd();
    });
    this.assistant.messages$.pipe(takeUntil(this.destroy$)).subscribe(messages => {
      this.messages = messages;
      this.scrollToEnd();
    });
    this.assistant.language$.pipe(takeUntil(this.destroy$)).subscribe(() => {
      this.starters = this.assistant.starterQuestions;
    });
    this.starters = this.assistant.starterQuestions;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen) this.assistant.close();
  }

  toggle(): void {
    this.assistant.toggle();
  }

  close(): void {
    this.assistant.close();
  }

  sendDraft(): void {
    const text = this.draft.trim();
    if (!text || this.loading) return;
    this.draft = '';
    this.assistant.send(text);
  }

  sendStarter(question: string): void {
    if (this.loading) return;
    this.assistant.send(question);
  }

  onInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendDraft();
    }
  }

  get lastSuggestions(): string[] {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.role === 'assistant' && m.suggestedQuestions?.length) {
        return m.suggestedQuestions;
      }
    }
    return [];
  }

  sourceLabel(source?: AiSource): string {
    switch (source) {
      case 'ai': return 'AI';
      case 'database': return 'Store data';
      case 'guide': return 'Guide';
      default: return 'Assistant';
    }
  }

  sourceClass(source?: AiSource): string {
    switch (source) {
      case 'ai': return 'source-ai';
      case 'database': return 'source-database';
      default: return 'source-guide';
    }
  }

  trackMessage(_index: number, msg: AiMessage): number {
    return msg.id;
  }

  private scrollToEnd(): void {
    setTimeout(() => {
      const el = this.messagesEnd?.nativeElement;
      if (el) el.scrollIntoView({ block: 'end', behavior: 'smooth' });
    }, 0);
  }
}
