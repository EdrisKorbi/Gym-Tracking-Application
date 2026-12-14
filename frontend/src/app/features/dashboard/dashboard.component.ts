import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs/operators';

import { MatToolbarModule } from '@angular/material/toolbar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';

import { AuthService } from '../../core/services/auth.service';
import { UserService } from '../../core/services/user.service';
import { WorkoutService } from '../../core/services/workout.service';

import { User } from '../../core/models/user.model';
import { WorkoutResponse } from '../../core/models/workout.model';

import { IconComponent } from '../../shared/ui/icon/icon.component';

export type AppSection = 'home' | 'workouts' | 'programs';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatToolbarModule,
    MatTabsModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
    IconComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly userService = inject(UserService);
  private readonly workoutService = inject(WorkoutService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentUser = signal<User | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly isDarkMode = signal<boolean>(false);
  readonly section = signal<AppSection>('home');
  readonly workoutAttentionBadge = signal<number>(0);

  readonly isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');
  readonly fullName = computed(() => {
    const user = this.currentUser();
    if (!user) return 'Athlete';
    return `${user.firstName} ${user.lastName}`.trim();
  });
  readonly initials = computed(() => {
    const user = this.currentUser();
    if (!user) return 'A';
    return `${user.firstName?.charAt(0) ?? ''}${user.lastName?.charAt(0) ?? ''}`.toUpperCase() || 'A';
  });

  ngOnInit(): void {
    this.isDarkMode.set(localStorage.getItem('theme') === 'dark');
    this.loadFreshProfile();
    this.refreshBadgeCounts();
    this.syncSectionFromUrl(this.router.url);

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((event) => this.syncSectionFromUrl(event.urlAfterRedirects));
  }

  private syncSectionFromUrl(url: string): void {
    if (url.includes('/workouts') || url.includes('/admin')) {
      this.section.set('workouts');
    } else if (url.includes('/programs')) {
      this.section.set('programs');
    } else {
      this.section.set('home');
    }
  }

  goToNewWorkout(): void {
    this.router.navigate(['/workouts/new']);
  }

  toggleTheme(): void {
    this.setTheme(!this.isDarkMode());
  }

  setTheme(dark: boolean): void {
    if (this.isDarkMode() === dark) return;

    const applyTheme = () => {
      this.isDarkMode.set(dark);
      if (dark) {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
      } else {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'light');
      }
    };

    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (doc.startViewTransition) {
      doc.startViewTransition(() => applyTheme());
    } else {
      applyTheme();
    }
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  private refreshBadgeCounts(): void {
    this.workoutService.getAllWorkouts(0, 50, 'date,desc').subscribe({
      next: (response) => {
        const workouts: WorkoutResponse[] = response.data.content || [];
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const actionableCount = workouts.filter((workout) => {
          if (workout.status === 'IN_PROGRESS') return true;
          if (workout.status === 'PLANNED') return new Date(workout.date) < today;
          return false;
        }).length;

        this.workoutAttentionBadge.set(actionableCount);
      },
      error: () => this.workoutAttentionBadge.set(0),
    });
  }

  private loadFreshProfile(): void {
    this.userService.getProfile().subscribe({
      next: (response) => {
        this.currentUser.set(response.data);
        this.authService.syncProfile(response.data);
        this.isLoading.set(false);
      },
      error: () => this.logout(),
    });
  }
}
