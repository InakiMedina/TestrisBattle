import { actionForKey } from './key-bindings';

describe('actionForKey', () => {
  it.each([
    ['KeyA', 'left'],
    ['ArrowLeft', 'left'],
    ['KeyD', 'right'],
    ['ArrowRight', 'right'],
    ['KeyS', 'softDrop'],
    ['ArrowDown', 'softDrop'],
    ['KeyW', 'rotate'],
    ['ArrowUp', 'rotate'],
    ['Space', 'hardDrop'],
  ])('%s → %s', (code, action) => {
    expect(actionForKey(code)).toBe(action);
  });

  it.each(['KeyZ', 'KeyX', 'KeyQ', 'Enter'])('%s no hace nada', (code) => {
    expect(actionForKey(code)).toBeNull();
  });
});
