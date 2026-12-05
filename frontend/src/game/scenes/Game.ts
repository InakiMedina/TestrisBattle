import { EventBus } from '../EventBus';
import { Core, GameObjects, Scene } from 'phaser';
import type { BoardSnapshot, PlayerStats } from '@shared/types/realtime.types';
import {
    GAME_EVENTS,
    REGISTRY,
    SQUARE_SIZE,
    headerRowsFor,
    type GameMode,
    type PowerResolution,
    type SpectatorState,
} from '../constants';
import { BLOCK_CELL_TEXTURE, CELL_FRAMES, RandomPiece, createCell } from '../components/RandomPiece';
import { CAPTURED_KEYS, actionForKey } from '../input/key-bindings';
import { BackgroundClock } from '../logic/background-clock';
import { boardSnapshotKey, parseBoardCells, toBoardSnapshot } from '../logic/board-snapshot';
import { BLOCK_CELL, COLS, ROWS, TetrisEngine, type Cell } from '../logic/TetrisEngine';

/** Paso máximo por cuadro cuando la pestaña está visible. */
const MAX_FRAME_MS = 1000;

/**
 * Partida de Tetris.
 * Las reglas viven en TetrisEngine; esta escena dibuja el tablero con los
 * cuadros del atlas 'pieces', lee el teclado y avanza el juego en update().
 *
 * En modo 'versus' Angular controla cuándo corre (registry 'running') y recibe
 * el puntaje, el tablero, las siguientes piezas y el fin del juego por `game.events`.
 * Con la pestaña en segundo plano, un reloj propio sigue avanzando el juego.
 *
 * En modo 'spectator' no hay motor ni teclado: solo dibuja el tablero del
 * rival que Angular escribe en el registry 'spectator'.
 */
export class Game extends Scene
{
    engine: TetrisEngine;
    currentPiece: RandomPiece;
    ghostPiece: RandomPiece;
    boardCells: GameObjects.Image[][] = [];
    /** Encabezado con Score, Level y Lines (solo en práctica). */
    score: GameObjects.Text | null = null;
    details: GameObjects.Text | null = null;

    private mode: GameMode = 'practice';
    /** Posición vertical (px) donde empieza el tablero: debajo del encabezado, si hay. */
    private boardTop = 0;
    private running = true;
    private lastScore = -1;
    private lastNext = '';
    private lastBoard = '';
    private overHandled = false;
    private backgroundClock: BackgroundClock | null = null;
    private pendingPowerActionIds: (number | null)[] = [];

    constructor ()
    {
        super('Game');
    }

    create ()
    {
        this.mode = this.registry.get(REGISTRY.mode) ?? 'practice';
        this.running = this.mode === 'practice' || this.registry.get(REGISTRY.running) === true;
        this.lastScore = -1;
        this.lastNext = '';
        this.lastBoard = '';
        this.overHandled = false;
        this.pendingPowerActionIds = [];
        this.boardTop = headerRowsFor(this.mode) * SQUARE_SIZE;

        const surfaceBackground = getComputedStyle(document.documentElement)
            .getPropertyValue('--app-surface-background')
            .trim();
        this.cameras.main.setBackgroundColor(surfaceBackground || '#35334f');

        this.drawBoardBackground();

        // Un cuadro por celda del tablero; se muestran u ocultan según el estado.
        this.boardCells = Array.from({ length: ROWS }, (_, y) =>
            Array.from({ length: COLS }, (_, x) =>
                createCell(this, CELL_FRAMES.I)
                    .setPosition(x * SQUARE_SIZE, this.boardTop + y * SQUARE_SIZE)
                    .setVisible(false)
            )
        );

        // En 1 vs 1 no hay encabezado: Score y Lines se ven en el panel lateral.
        if (this.boardTop > 0) {
            this.score = this.add.text(SQUARE_SIZE * COLS / 2, 40, '', {
                fontFamily: 'Arial',
                fontSize: '22px',
                color: '#ffffff',
                align: 'center'
            }).setOrigin(0.5);

            this.details = this.add.text(SQUARE_SIZE * COLS / 2, 80, '', {
                fontFamily: 'Arial',
                fontSize: '16px',
                color: '#e8ad00',
                align: 'center'
            }).setOrigin(0.5);
        }

        if (this.mode === 'spectator') {
            this.createSpectator();
        } else {
            this.createPlayer();
        }

        EventBus.emit('current-scene-ready', this);
    }

    override update (_time: number, delta: number)
    {
        if (this.mode === 'spectator') return;
        if (!this.running || this.engine.isOver) return;
        this.engine.advance(Math.min(delta, MAX_FRAME_MS));
        this.emitResolvedPowers();
        this.emitChanges();
        this.render();
    }

    // -------------------------------------------------------------------------
    // Jugador (práctica y 1 vs 1)
    // -------------------------------------------------------------------------

    private createPlayer ()
    {
        const initialStats: PlayerStats | null = this.registry.get(REGISTRY.initialStats) ?? null;
        const initialBoard: BoardSnapshot | null = this.registry.get(REGISTRY.initialBoard) ?? null;
        this.engine = new TetrisEngine(initialStats ?? {}, parseBoardCells(initialBoard?.cells));

        this.ghostPiece = new RandomPiece(this, this.boardTop, 0.25);
        this.currentPiece = new RandomPiece(this, this.boardTop);

        this.setupKeyboard();

        // Angular cambia 'running' cuando inicia o termina la partida.
        const onRunningChange = (_parent: unknown, value: boolean) => { this.running = value; };
        this.registry.events.on(`changedata-${REGISTRY.running}`, onRunningChange);

        // El juego del jugador sigue avanzando en segundo plano y puede recibir poderes.
        if (this.mode === 'practice' || this.mode === 'versus') {
            this.game.events.on(GAME_EVENTS.applyPower, this.onPower, this);
            this.backgroundClock = new BackgroundClock((elapsed) => this.advanceInBackground(elapsed));
            this.game.events.on(Core.Events.HIDDEN, this.onHidden, this);
            this.game.events.on(Core.Events.VISIBLE, this.onVisible, this);
            if (document.hidden) this.onHidden();
        }

        this.events.once('shutdown', () => {
            this.registry.events.off(`changedata-${REGISTRY.running}`, onRunningChange);
            this.input.keyboard?.off('keydown');
            this.game.events.off(Core.Events.HIDDEN, this.onHidden, this);
            this.game.events.off(Core.Events.VISIBLE, this.onVisible, this);
            this.game.events.off(GAME_EVENTS.applyPower, this.onPower, this);
            this.backgroundClock?.stop();
            this.backgroundClock = null;
        });

        this.emitChanges();
        this.render();
    }

    /** Aplica el poder al tablero; algunos esperan a que se fije la pieza. */
    private onPower ({ power, actionId }: PowerResolution)
    {
        if (this.engine.isOver) return;
        const deferred = this.engine.applyPower(power);
        if (deferred) {
            this.pendingPowerActionIds.push(actionId);
        } else {
            this.game.events.emit(GAME_EVENTS.powerResolved, { power, actionId } satisfies PowerResolution);
        }
        this.emitChanges();
        this.render();
    }

    private emitResolvedPowers ()
    {
        for (const power of this.engine.takeResolvedPowers()) {
            const actionId = this.pendingPowerActionIds.shift() ?? null;
            this.game.events.emit(GAME_EVENTS.powerResolved, { power, actionId } satisfies PowerResolution);
        }
    }

    private onHidden ()
    {
        this.backgroundClock?.start();
    }

    private onVisible ()
    {
        // Phaser reanuda su ciclo; desde aquí vuelve a avanzar en update().
        this.backgroundClock?.stop();
        this.render();
    }

    /** Con la pestaña oculta: avanza el tiempo real transcurrido y avisa a Angular. */
    private advanceInBackground (elapsed: number)
    {
        if (!this.running || this.engine.isOver) return;
        this.engine.advance(elapsed);
        this.emitResolvedPowers();
        this.emitChanges();
    }

    private setupKeyboard ()
    {
        const keyboard = this.input.keyboard;
        if (!keyboard) return;

        // Evita que las flechas y el espacio desplacen la página.
        keyboard.addCapture(CAPTURED_KEYS);

        keyboard.on('keydown', (event: KeyboardEvent) => {
            if (!this.running || this.engine.isOver) return;
            if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;

            const action = actionForKey(event.code);
            // El dado lo lanza Angular (y el servidor); aquí solo se avisa.
            if (action === 'power') {
                if (this.mode === 'versus') this.game.events.emit(GAME_EVENTS.powerRequest);
                return;
            }

            switch (action) {
                case 'left': this.engine.moveLeft(); break;
                case 'right': this.engine.moveRight(); break;
                case 'softDrop': this.engine.softDrop(); break;
                case 'rotate': this.engine.rotate(1); break;
                case 'hardDrop': this.engine.hardDrop(); break;
                default: return;
            }
            this.emitChanges();
            this.render();
        });
    }

    private render ()
    {
        const { board, current, isOver, stats } = this.engine;

        this.drawCells(board, isOver);

        if (current) {
            this.ghostPiece.show(current, this.engine.ghostY);
            this.currentPiece.show(current);
        } else {
            this.ghostPiece.hide();
            this.currentPiece.hide();
        }

        this.drawHeader(stats);
    }

    /** Avisa a Angular de los cambios y maneja el fin del juego. */
    private emitChanges ()
    {
        const { stats, isOver } = this.engine;

        if (stats.score !== this.lastScore) {
            this.lastScore = stats.score;
            this.game.events.emit(GAME_EVENTS.stats, { ...stats });
        }

        const next = this.engine.nextPieces;
        const key = next.join('');
        if (key !== this.lastNext) {
            this.lastNext = key;
            this.game.events.emit(GAME_EVENTS.next, next);
        }

        if (this.mode === 'versus') {
            const snapshot = toBoardSnapshot(this.engine.board, this.engine.current, next);
            const boardKey = boardSnapshotKey(snapshot);
            if (boardKey !== this.lastBoard) {
                this.lastBoard = boardKey;
                this.game.events.emit(GAME_EVENTS.board, snapshot);
            }
        }

        if (isOver && !this.overHandled) {
            this.overHandled = true;
            this.game.events.emit(GAME_EVENTS.over, { ...stats });
            this.render();
        }
    }

    // -------------------------------------------------------------------------
    // Espectador (tablero del rival)
    // -------------------------------------------------------------------------

    private createSpectator ()
    {
        const onSpectatorChange = (_parent: unknown, value: SpectatorState | null) => this.renderSpectator(value);
        this.registry.events.on(`changedata-${REGISTRY.spectator}`, onSpectatorChange);
        this.events.once('shutdown', () => {
            this.registry.events.off(`changedata-${REGISTRY.spectator}`, onSpectatorChange);
        });

        this.renderSpectator(this.registry.get(REGISTRY.spectator) ?? null);
    }

    private renderSpectator (state: SpectatorState | null)
    {
        const board = parseBoardCells(state?.board?.cells) ?? emptyBoard();

        // La pieza que va cayendo se dibuja sobre las piezas fijas (sin sombra).
        const active = state?.board?.active;
        if (active && !state?.finished) {
            for (const [x, y] of active.cells) {
                if (y >= 0 && y < ROWS && x >= 0 && x < COLS) board[y]![x] = active.type;
            }
        }

        this.drawCells(board, state?.finished ?? false);
        this.drawHeader(state?.stats ?? { score: 0, level: 0, lines: 0 });
    }

    // -------------------------------------------------------------------------
    // Dibujo común
    // -------------------------------------------------------------------------

    private drawBoardBackground ()
    {
        const width = COLS * SQUARE_SIZE;
        const height = ROWS * SQUARE_SIZE;

        this.add.rectangle(0, this.boardTop, width, height, 0x0a0919, 0.85).setOrigin(0);

        const grid = this.add.graphics();
        grid.lineStyle(1, 0xffffff, 0.06);
        for (let x = 0; x <= COLS; x++) {
            grid.lineBetween(x * SQUARE_SIZE, this.boardTop, x * SQUARE_SIZE, this.boardTop + height);
        }
        for (let y = 0; y <= ROWS; y++) {
            grid.lineBetween(0, this.boardTop + y * SQUARE_SIZE, width, this.boardTop + y * SQUARE_SIZE);
        }
    }

    private drawCells (board: Cell[][], isOver: boolean)
    {
        board.forEach((row, y) =>
            row.forEach((cell, x) => {
                const image = this.boardCells[y][x];
                if (!cell) {
                    image.setVisible(false);
                    return;
                }
                if (cell === BLOCK_CELL) image.setTexture(BLOCK_CELL_TEXTURE);
                else image.setTexture('pieces', CELL_FRAMES[cell]);
                image.setVisible(true)
                    .setDisplaySize(SQUARE_SIZE, SQUARE_SIZE)
                    .setTint(isOver ? 0x777777 : 0xffffff);
            })
        );
    }

    private drawHeader (stats: PlayerStats)
    {
        this.score?.setText(`Score: ${stats.score}`);
        this.details?.setText(`Level ${stats.level}   ·   Lines ${stats.lines}`);
    }
}

function emptyBoard (): Cell[][]
{
    return Array.from({ length: ROWS }, () => Array<Cell>(COLS).fill(null));
}
