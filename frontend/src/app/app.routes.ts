// frontend/src/app/app.routes.ts
import { Routes } from '@angular/router';
import { Login } from './features/player/pages/login/login';
import { Signin } from './features/player/pages/signin/signin';
import { ForgotPassword } from './features/player/pages/forgot-password/forgot-password';
import { PerfilPage } from './features/player/pages/profile/perfil-page';
import { Ranking } from './features/player/pages/ranking/ranking';
import { Forbidden } from './features/errors/pages/forbidden/forbidden/forbidden';
import { NotFound } from './features/errors/pages/not-found/not-found/not-found';
import { UsersList } from './features/admin/pages/users-list/users-list';
import { MainLayout } from './shared/layouts/main-layout/main-layout';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';
import { roleGuard } from './core/auth/role.guard';
import { matchActivityGuard } from './core/realtime/match-activity.guard';

export const routes: Routes = [
	{
		path: '',
		redirectTo: 'login',
		pathMatch: 'full'
	},
	{
		path: '',
		component: MainLayout,
		canActivate: [authGuard],
		canActivateChild: [authGuard],
		children: [
			{
				path: 'practice',
				// Carga diferida: Phaser solo se descarga al entrar a esta vista.
				loadComponent: () =>
					import('./features/player/pages/practice/practice').then((m) => m.Practice),
				canActivate: [roleGuard],
				data: { roles: ['usuario'] },
			},
			{
				path: 'ranking',
				component: Ranking,
				canActivate: [roleGuard],
				data: { roles: ['usuario'] },
			},
			{
				path: 'profile',
				component: PerfilPage,
				canActivate: [roleGuard],
				data: { roles: ['usuario'] },
			},
			{
				path: 'versus',
				// Carga diferida: Phaser solo se descarga al entrar a esta vista.
				loadComponent: () =>
					import('./features/player/pages/versus/versus').then((m) => m.Versus),
				canDeactivate: [matchActivityGuard],
				canActivate: [roleGuard],
				data: { roles: ['usuario'] },
			},
		]
	},
	{
		path: 'admin',
		canActivateChild: [authGuard],
		children: [
			{
				path: '',
				pathMatch: 'full',
				redirectTo: 'users',
			},
			{
				path: 'users',
				component: UsersList,
				canActivate: [roleGuard],
				data: { roles: ['admin'] },
			},
			{
				path: 'game',
				component: NotFound,
				canActivate: [roleGuard],
				data: { roles: ['admin'] },
			},
			{
				path: 'stats',
				component: NotFound,
				canActivate: [roleGuard],
				data: { roles: ['admin'] },
			},
		],
	},
	{
		path: 'login',
		component: Login,
		canActivate: [guestGuard]
	},
	{
		path: 'signin',
		component: Signin,
		canActivate: [guestGuard]
	},
	{
		path: 'forgot-password',
		component: ForgotPassword,
		canActivate: [guestGuard]
	},
	{
		path: 'access-denied',
		component: Forbidden
	},
	{
		// Se muestra sin cambiar la URL
		path: '**',
		component: NotFound,
		canActivate: [roleGuard],
		data: { roles: ['usuario'] },
	}
];
