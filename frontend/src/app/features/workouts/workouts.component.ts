import { Component, inject, OnInit, signal, DestroyRef, computed } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';
import { WorkoutService } from '../../core/services/workout.service';
import { WorkoutResponse, WorkoutStatus, WorkoutRequest } from '../../core/models/workout.model';
import { IconComponent, IconName } from '../../shared/ui/icon/icon.component';
import { NeuSegmentedComponent } from '../../shared/ui/neu-segmented/neu-segmented.component';
import { NeuButtonComponent } from '../../shared/ui/neu-button/neu-button.component';

@Component({
  selector: 'app-workouts',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent, NeuSegmentedComponent, NeuButtonComponent],
  templateUrl: './workouts.component.html',
  styleUrls: ['./workouts.component.scss'],
  providers: [DatePipe]
})
export class WorkoutsComponent implements OnInit {
  private readonly workoutService = inject(WorkoutService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  workouts = signal<WorkoutResponse[]>([]);
  hasInitialLoaded = signal<boolean>(false);
  isRefetching = signal<boolean>(false);
  updatingWorkoutId = signal<string | null>(null);
  actionError = signal<string | null>(null);

  currentPage = signal<number>(0);
  pageSize = signal<number>(10);
  totalElements = signal<number>(0);
  totalPages = signal<number>(0);

  viewOptions = ['List', 'Calendar'];
  activeView = signal<'list' | 'calendar'>('list');
  selectedViewLabel = computed(() => (this.activeView() === 'calendar' ? 'Calendar' : 'List'));
  statusFilter = signal<WorkoutStatus | 'ALL'>('ALL');

  private lastFetchedPage: number | null = null;
  showNewWorkoutMenu = signal<boolean>(false);

  displayedWorkouts = computed(() => {
    const raw = this.workouts();
    const filter = this.statusFilter();
    const filtered = filter === 'ALL' ? raw : raw.filter(w => w.status === filter);

    const statusPriority: Record<WorkoutStatus, number> = {
      IN_PROGRESS: 0,
      PLANNED: 1,
      COMPLETED: 2,
      SKIPPED: 3
    };

    return [...filtered].sort((a, b) => {
      const priorityDiff = statusPriority[a.status] - statusPriority[b.status];
      if (priorityDiff !== 0) return priorityDiff;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  });

  rangeStart = computed(() => (this.totalElements() === 0 ? 0 : this.currentPage() * this.pageSize() + 1));
  rangeEnd = computed(() => Math.min((this.currentPage() + 1) * this.pageSize(), this.totalElements()));

  ngOnInit(): void {
    this.route.queryParams
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const page = params['page'] ? parseInt(params['page'], 10) : 0;
        const view = params['view'] === 'calendar' ? 'calendar' : 'list';
        const filter = (params['status'] as WorkoutStatus | 'ALL') || 'ALL';

        this.currentPage.set(page);
        this.activeView.set(view);
        this.statusFilter.set(filter);

        if (!this.hasInitialLoaded() || this.lastFetchedPage !== page) {
          this.lastFetchedPage = page;
          this.loadWorkouts();
        }
      });
  }

  loadWorkouts(): void {
    this.isRefetching.set(true);

    this.workoutService
      .getAllWorkouts(this.currentPage(), this.pageSize(), 'date,desc')
      .pipe(
        finalize(() => {
          this.isRefetching.set(false);
          this.hasInitialLoaded.set(true);
        })
      )
      .subscribe({
        next: response => {
          this.workouts.set(response.data.content);
          this.totalElements.set(response.data.totalElements);
          this.totalPages.set(response.data.totalPages);
        },
        error: err => console.error('Failed to load workouts', err)
      });
  }

  updateUrlParams(params: Record<string, string | number>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge'
    });
  }

  setFilter(status: WorkoutStatus | 'ALL'): void {
    if (this.statusFilter() === status) return;
    this.updateUrlParams({ status, page: 0 });
  }

  onViewSegmentChange(label: string): void {
    const view = label === 'Calendar' ? 'calendar' : 'list';
    if (this.activeView() === view) return;
    this.updateUrlParams({ view });
  }

  goToPage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.updateUrlParams({ page });
    }
  }

  toggleNewMenu(): void {
    this.showNewWorkoutMenu.update(v => !v);
  }

  skipWorkout(workout: WorkoutResponse): void {
    this.transitionStatus(workout, 'SKIPPED');
  }

  restoreWorkout(workout: WorkoutResponse): void {
    this.transitionStatus(workout, 'PLANNED');
  }

  private transitionStatus(workout: WorkoutResponse, nextStatus: WorkoutStatus): void {
    if (workout.status === nextStatus || this.updatingWorkoutId() !== null) return;

    this.updatingWorkoutId.set(workout.id);
    this.actionError.set(null);

    const payload: WorkoutRequest = {
      name: workout.name,
      date: workout.date,
      routineId: workout.routineId,
      phaseId: workout.phaseId,
      status: nextStatus,
      exercises: (workout.exercises ?? []).map(ex => ({
        id: ex.id,
        name: ex.name,
        sets: ex.sets,
        reps: ex.reps,
        weight: ex.weight,
        exerciseOrder: ex.exerciseOrder
      }))
    };

    this.workoutService
      .updateWorkout(workout.id, payload)
      .pipe(finalize(() => this.updatingWorkoutId.set(null)))
      .subscribe({
        next: () => this.loadWorkouts(),
        error: err => {
          console.error('Failed to update workout status', err);
          this.actionError.set(err?.error?.message ?? 'Failed to update workout status.');
        }
      });
  }

  isOverdue(workout: WorkoutResponse): boolean {
    if (workout.status !== 'PLANNED') return false;
    const workoutDate = new Date(workout.date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return workoutDate < today;
  }

  getStatusConfig(status: WorkoutStatus): { icon: IconName; label: string; tone: string } {
    switch (status) {
      case 'PLANNED':
        return { icon: 'planned', label: 'Planned', tone: 'info' };
      case 'IN_PROGRESS':
        return { icon: 'in-progress', label: 'In progress', tone: 'primary' };
      case 'COMPLETED':
        return { icon: 'completed', label: 'Completed', tone: 'success' };
      case 'SKIPPED':
        return { icon: 'skipped', label: 'Skipped', tone: 'neutral' };
    }
  }
}