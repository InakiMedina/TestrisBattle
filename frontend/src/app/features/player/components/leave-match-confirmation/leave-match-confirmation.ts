import { Component, input, output } from '@angular/core';
import type { LeaveConfirmationStage } from '../../../../core/realtime/match-activity.service';

@Component({
  selector: 'app-leave-match-confirmation',
  standalone: true,
  templateUrl: './leave-match-confirmation.html',
  styleUrl: './leave-match-confirmation.scss',
})
export class LeaveMatchConfirmation {
  readonly stage = input.required<LeaveConfirmationStage>();
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
