import { SendThrottle } from './send-throttle';

describe('SendThrottle', () => {
  let now: number;
  let sent: number[];
  let throttle: SendThrottle<number>;

  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    sent = [];
    throttle = new SendThrottle(100, (value) => sent.push(value), () => now);
  });

  afterEach(() => {
    throttle.cancel();
    vi.useRealTimers();
  });

  it('envía de inmediato el primer valor', () => {
    throttle.push(1);
    expect(sent).toEqual([1]);
  });

  it('dentro del intervalo guarda solo el último y lo envía al cumplirse', () => {
    throttle.push(1);
    now = 40;
    throttle.push(2);
    throttle.push(3);
    expect(sent).toEqual([1]);

    now = 100;
    vi.advanceTimersByTime(60);
    expect(sent).toEqual([1, 3]);
  });

  it('envía al llegar un valor nuevo aunque el temporizador se haya retrasado', () => {
    throttle.push(1);
    now = 30;
    throttle.push(2); // programa el envío, pero el navegador lo retrasa
    now = 1000;
    throttle.push(3); // ya pasó el intervalo: se envía sin esperar al temporizador
    expect(sent).toEqual([1, 3]);
  });

  it('flush() envía el pendiente y cancel() lo descarta', () => {
    throttle.push(1);
    now = 10;
    throttle.push(2);
    throttle.flush();
    expect(sent).toEqual([1, 2]);

    now = 20;
    throttle.push(3);
    throttle.cancel();
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([1, 2]);
  });
});
