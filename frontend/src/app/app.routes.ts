import { Routes } from '@angular/router';
import { guestGuard } from './core/guards/guest.guard';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';

export const routes: Routes = [
    {
        path: 'login',
        loadComponent: () => import('./features/auth/login/login.component').then(m => m.LoginComponent),
        canActivate: [guestGuard]
    },
    {
        path: 'register',
        loadComponent: () => import('./features/auth/register/register.component').then(m => m.RegisterComponent),
        canActivate: [guestGuard]
    },
    {
        path: '',
        loadComponent: () => import('./features/dashboard/dashboard.component').then(m => m.DashboardComponent),
        canActivate: [authGuard],
        // Enterprise Child Routes
        children: [
            {
                path: '',
                redirectTo: 'overview',
                pathMatch: 'full'
            },
            {
                path: 'overview',
                loadComponent: () => import('./features/dashboard/overview/overview.component').then(m => m.OverviewComponent)
            },
            {
                path: 'workouts',
                loadComponent: () => import('./features/workouts/workouts.component').then(m => m.WorkoutsComponent)
            },
            {
                path: 'workouts/new',
                loadComponent: () => import('./features/workouts/workout-builder/workout-builder.component').then(m => m.WorkoutBuilderComponent)
            },
            {
                path: 'workouts/:id', // This now safely catches actual UUIDs like "550e8400-e29b-41d4-a716-446655440000"
                loadComponent: () => import('./features/workouts/workout-execution/workout-execution.component').then(m => m.WorkoutExecutionComponent)
            },
            {
                path: 'programs',
                redirectTo: 'programs/templates',
                pathMatch: 'full'
            },
            {
                path: 'programs/templates',
                loadComponent: () => import('./features/programs/program-templates/program-templates.component').then(m => m.ProgramTemplatesComponent)
            },
            {
                path: 'programs/builder',
                loadComponent: () => import('./features/programs/program-builder/program-builder.component').then(m => m.ProgramBuilderComponent)
            },
            {
                path: 'programs/builder/:id',
                loadComponent: () => import('./features/programs/program-builder/program-builder.component').then(m => m.ProgramBuilderComponent)
            },
            {
                path: 'admin',
                loadComponent: () => import('./features/admin/admin-users/admin-users.component').then(m => m.AdminUsersComponent),
                canActivate: [adminGuard]
            }
        ]
    },
    {
        path: '**',
        redirectTo: ''
    }
];