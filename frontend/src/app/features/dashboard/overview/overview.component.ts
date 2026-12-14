import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { RouterModule } from '@angular/router';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { AuthService } from '../../../core/services/auth.service';
import { WorkoutService } from '../../../core/services/workout.service';
import { DashboardStatsService } from '../../../core/services/dashboard-stats.service';

import { KpiCard } from '../../../core/models/kpi-card.model';
import { WorkoutResponse, WorkoutStatus } from '../../../core/models/workout.model';

import { IconComponent, IconName } from '../../../shared/ui/icon/icon.component';

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [
    DatePipe,
    NgClass,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    IconComponent,
  ],
  templateUrl: './overview.component.html',
  styleUrls: ['./overview.component.scss'],
})
export class OverviewComponent implements OnInit {
  private readonly workoutService = inject(WorkoutService);
  private readonly dashboardStatsService = inject(DashboardStatsService);
  private readonly authService = inject(AuthService);

  readonly currentUser = this.authService.currentUser;
  readonly kpiCards = signal<KpiCard[]>([]);
  readonly workouts = signal<WorkoutResponse[]>([]);
  readonly isLoading = signal<boolean>(true);

  readonly firstName = computed(() => this.currentUser()?.firstName || 'there');
  readonly greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  });

  readonly todaysWorkout = computed<WorkoutResponse | null>(() => {
    const all = this.workouts();
    if (all.length === 0) return null;

    const todayKey = new Date().toDateString();
    const today = all.find((workout) => new Date(workout.date).toDateString() === todayKey);

    if (today) return today;

    const now = Date.now();
    const upcoming = all
      .filter(
        (workout) =>
          (workout.status === 'PLANNED' || workout.status === 'IN_PROGRESS') &&
          new Date(workout.date).getTime() >= now
      )
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    return upcoming[0] ?? null;
  });

  readonly todayIsFuture = computed(() => {
    const workout = this.todaysWorkout();
    return !!workout && new Date(workout.date).toDateString() !== new Date().toDateString();
  });

  readonly recentWorkouts = computed(() => this.workouts().slice(0, 5));

  readonly activeProgramCount = computed(
    () => this.workouts().filter((workout) => workout.status === 'IN_PROGRESS').length
  );

  ngOnInit(): void {
    this.workoutService.getAllWorkouts(0, 100, 'date,desc').subscribe({
      next: (response) => {
        const workouts = response.data.content ?? [];
        this.workouts.set(workouts);
        this.kpiCards.set(this.dashboardStatsService.calculateKpis(workouts));
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.kpiCards.set(this.dashboardStatsService.calculateKpis([]));
      },
    });
  }

  statusLabel(status: WorkoutStatus): string {
    switch (status) {
      case 'PLANNED':
        return 'Upcoming';
      case 'IN_PROGRESS':
        return 'In progress';
      case 'COMPLETED':
        return 'Done';
      case 'SKIPPED':
        return 'Skipped';
      default:
        return status;
    }
  }

  statusClass(status: WorkoutStatus): string {
    switch (status) {
      case 'PLANNED':
        return 'status-upcoming';
      case 'IN_PROGRESS':
        return 'status-in-progress';
      case 'COMPLETED':
        return 'status-completed';
      case 'SKIPPED':
        return 'status-skipped';
      default:
        return '';
    }
  }

  workoutIcon(status: WorkoutStatus): IconName {
    switch (status) {
      case 'COMPLETED':
        return 'completed';
      case 'IN_PROGRESS':
        return 'in-progress';
      case 'SKIPPED':
        return 'skipped';
      default:
        return 'planned';
    }
  }

  workoutActionLabel(status: WorkoutStatus): string {
    switch (status) {
      case 'COMPLETED':
        return 'View session';
      case 'IN_PROGRESS':
        return 'Continue workout';
      case 'SKIPPED':
        return 'Review';
      default:
        return 'Start workout';
    }
  }
}
