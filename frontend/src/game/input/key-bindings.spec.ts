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
    ['KeyQ', 'power'],
  ])('%s → %s', (code, action) => {
    expect(actionForKey(code)).toBe(action);
  });

  it.each(['KeyZ', 'KeyX', 'KeyE', 'Enter'])('%s no hace nada', (code) => {
    expect(actionForKey(code)).toBeNull();
  });
});
