import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame } from './scenes/Game';
import { MainMenu } from './scenes/MainMenu';
import { AUTO, Core, Game, Scale } from 'phaser';
import { EventBus } from './EventBus';
import { HiddenBoot } from './logic/hidden-boot';
import { Preloader } from './scenes/Preloader';
import { REGISTRY, SQUARE_SIZE, headerRowsFor, type GameMode } from './constants';
import { COLS, ROWS } from './logic/TetrisEngine';
import type { BoardSnapshot, PlayerStats } from '@shared/types/realtime.types';
import type { SpectatorState } from './constants';


// Documentación de phaser y su configuración:
// https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
// El alto depende del modo: en práctica hay 4 filas de encabezado sobre el tablero.
const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: SQUARE_SIZE * COLS,
    height: SQUARE_SIZE * ROWS,
    parent: 'game-container',
    backgroundColor: '#028af8',
    scale: {
        mode: Scale.FIT,
        autoCenter: Scale.CENTER_BOTH
    },
    scene: [
        Boot,
        Preloader,
        MainMenu,
        MainGame,
        GameOver
    ]
};

export interface StartGameOptions {
    mode?: GameMode;
    /** Solo en 'versus': si el juego avanza (Angular lo cambia al iniciar/terminar). */
    running?: boolean;
    /** Puntaje con el que arranca (para retomar una partida tras recargar la página). */
    initialStats?: PlayerStats | null;
    /** Tablero con el que arranca (para retomar una partida tras recargar la página). */
    initialBoard?: BoardSnapshot | null;
    /** Solo en 'spectator': estado del rival a dibujar. */
    spectator?: SpectatorState | null;
}

const StartGame = (parent: string | HTMLElement, options: StartGameOptions = {}) => {

    const mode = options.mode ?? 'practice';
    const height = SQUARE_SIZE * (ROWS + headerRowsFor(mode));
    const game = new Game({ ...config, height, parent });

    // El registry existe desde la construcción; las escenas lo leen al crearse.
    game.registry.set(REGISTRY.mode, options.mode ?? 'practice');
    game.registry.set(REGISTRY.running, options.running ?? true);
    game.registry.set(REGISTRY.initialStats, options.initialStats ?? null);
    game.registry.set(REGISTRY.initialBoard, options.initialBoard ?? null);
    game.registry.set(REGISTRY.spectator, options.spectator ?? null);

    // En 1 vs 1 el juego debe arrancar aunque la pestaña esté oculta al crearse.
    if (mode === 'versus') bootWhileHidden(game);

    return game;

}

/**
 * Mientras la pestaña esté oculta y la escena del juego no exista, avanza el
 * arranque de Phaser (ver HiddenBoot). Termina cuando la escena del juego avisa
 * que está lista o cuando se destruye el juego.
 */
function bootWhileHidden (game: Game)
{
    const boot = new HiddenBoot(game);
    const onVisibilityChange = () => boot.update();
    const onSceneReady = (scene: Phaser.Scene) =>
    {
        if (scene.game !== game || scene.scene.key !== 'Game') return;
        boot.markBooted();
        cleanup();
    };
    const cleanup = () =>
    {
        boot.stop();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        EventBus.off('current-scene-ready', onSceneReady);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    EventBus.on('current-scene-ready', onSceneReady);
    game.events.once(Core.Events.DESTROY, cleanup);
    boot.update();
}

export default StartGame;