import { Component } from '@angular/core';
import { ChatComponent } from './components/chat/chat.component';

@Component({
  selector: 'app-root',
  imports: [ChatComponent],
  template: `<app-chat />`,
  styles: [`:host { display: block; height: 100%; }`],
})
export class App {}
