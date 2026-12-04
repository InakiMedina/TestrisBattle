import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';

import { PoderRanking, MejorPartida, VistaRanking, } from '../../../../../../shared/interfaces/ranking-interface';

import { AuthService } from '../../../../../../core/auth/auth.service';

import { ProfileDataService } from '../../../../../../services/profile-data.service';

@Component({
  selector: 'app-ranking',
  standalone: true,
  imports: [],
  templateUrl: './ranking.html',
  styleUrl: './ranking.scss',
})
export class Ranking implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly profileData = inject(ProfileDataService);

  private readonly cdr = inject(ChangeDetectorRef);

  vistaActiva: VistaRanking = 'puntos';

  mejoresPartidas: MejorPartida[] = [];
  poderesMasUsados: PoderRanking[] = [];

  ngOnInit(): void {
    this.profileData.loadAll().subscribe({
      next: (matches) => {
        // loadAll actualiza el usuario; ahora podemos leer los poderes frescos.
        this.cargarPoderes();

        this.mejoresPartidas = [...matches]
          .sort((a, b) => b.score - a.score)
          .slice(0, 3)
          .map((partida, index) => ({
            posicion: index + 1,
            rival: partida.opponentUsername,
            puntaje: partida.score,
            fecha: new Date(partida.startedAt).toLocaleDateString(),
          }));

          // para que actualice cuando haces refresh
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('No se pudieron cargar los datos del ranking', error);
      },
    });
    // notificar a angular que debe actualizar
    this.cdr.markForCheck();
  }

  private cargarPoderes(): void {
    // Sin estadísticas todavía: se muestran todos los poderes con 0 usos.
    const powers = this.auth.currentUser()?.stats.powers;

    const datosPoderes: Omit<PoderRanking, 'posicion' | 'usos'>[] = [
      {
        id: 'push',
        name: 'Push',
        description: 'Altera la posición de las piezas del oponente.',
        image: '/power/push.png',
      },
      {
        id: 'shuffle',
        name: 'Shuffle',
        description: 'Mezcla las piezas del oponente.',
        image: '/power/shuffle.png',
      },
      {
        id: 'block',
        name: 'Block',
        description: 'Genera obstáculos en el tablero del oponente.',
        image: '/power/block.png',
      },
      {
        id: 'gravity-minus',
        name: 'Gravity -',
        description: 'Disminuye temporalmente la velocidad de caída.',
        image: '/power/gravity-.png',
      },
      {
        id: 'gravity-plus',
        name: 'Gravity +',
        description: 'Aumenta temporalmente la velocidad de caída.',
        image: '/power/gravity+.png',
      },
      {
        id: 'chaos',
        name: 'Chaos',
        description: 'Altera las condiciones de juego del oponente.',
        image: '/power/chaos.png',
      },
    ];

    this.poderesMasUsados = datosPoderes
      .map((poder) => ({
        ...poder,
        usos: powers?.[poder.id as keyof typeof powers] ?? 0,
      }))
      // Todos los poderes, del más usado al menos usado.
      .sort((a, b) => b.usos - a.usos)
      .map((poder, index) => ({
        ...poder,
        posicion: index + 1,
      }));
  }

  cambiarVista(vista: VistaRanking): void {
    this.vistaActiva = vista;
  }

  obtenerCopa(): string {
    return '/elements/copa.png';
  }
}