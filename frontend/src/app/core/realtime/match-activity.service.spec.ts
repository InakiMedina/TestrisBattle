import { TestBed } from '@angular/core/testing';
import { NotificationService } from '../notifications/notification.service';
import { RealtimeService } from './realtime.service';
import { MatchActivityService } from './match-activity.service';

describe('MatchActivityService', () => {
  let service: MatchActivityService;
  let request: ReturnType<typeof vi.fn>;
  let send: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    request = vi.fn();
    send = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        MatchActivityService,
        { provide: RealtimeService, useValue: { request, send } },
        { provide: NotificationService, useValue: { error: vi.fn() } },
      ],
    });
    service = TestBed.inject(MatchActivityService);
  });

  it('leaves the queue without asking for confirmation', async () => {
    service.setStage('queue');
    request.mockResolvedValue({ ok: true });

    await expect(service.requestLeave()).resolves.toBe('continue');

    expect(request).toHaveBeenCalledWith('queue:leave');
    expect(service.stage()).toBe('free');
    expect(service.confirmation()).toBeNull();
  });

  it('confirms pre-game departure and continues navigation without a result', async () => {
    service.setStage('match-start');
    request.mockResolvedValue({ ok: true, outcome: 'pre-start-cancelled' });

    const leave = service.requestLeave();
    expect(service.confirmation()).toBe('match-start');
    service.resolveLeaveConfirmation(true);

    await expect(leave).resolves.toBe('continue');
    expect(request).toHaveBeenCalledWith('match:leave');
    expect(service.stage()).toBe('free');
  });

  it('confirms in-game departure and stays to show the forfeit result', async () => {
    service.setStage('playing');
    service.setLatestStats({ score: 120, level: 2, lines: 4 });
    request.mockResolvedValue({ ok: true, outcome: 'forfeit' });

    const leave = service.requestLeave();
    expect(service.confirmation()).toBe('playing');
    service.resolveLeaveConfirmation(true);

    await expect(leave).resolves.toBe('stay');
    expect(request).toHaveBeenCalledWith('match:leave');
    expect(send).toHaveBeenCalledWith('game:update', { score: 120, level: 2, lines: 4 });
  });
});
