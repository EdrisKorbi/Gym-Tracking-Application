import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';

import { WorkoutService } from '../../../core/services/workout.service';
import { WorkoutResponse, WorkoutStatus, ExerciseRequest } from '../../../core/models/workout.model';
import { ExecutionSetRow, ExecutionExerciseBlock } from '../../../core/models/workout-execution.model';
import { IconComponent, IconName } from '../../../shared/ui/icon/icon.component';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatProgressBarModule } from '@angular/material/progress-bar';

@Component({
  selector: 'app-workout-execution',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    IconComponent,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatProgressBarModule,
  ],
  templateUrl: './workout-execution.component.html',
  styleUrls: ['./workout-execution.component.scss'],
  providers: [DatePipe]
})
export class WorkoutExecutionComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly workoutService = inject(WorkoutService);
  private readonly destroyRef = inject(DestroyRef);

  workout = signal<WorkoutResponse | null>(null);
  exerciseBlocks = signal<ExecutionExerciseBlock[]>([]);

  isLoading = signal<boolean>(true);
  isSaving = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  elapsedSeconds = signal<number>(0);
  isTimerRunning = signal<boolean>(false);
  private timerIntervalId: ReturnType<typeof setInterval> | null = null;

  showAddExercisePanel = signal<boolean>(false);
  newExerciseName = signal<string>('');
  newExerciseSets = signal<number>(3);
  newExerciseReps = signal<number>(10);
  newExerciseWeight = signal<number>(60);

  formattedClock = computed(() => {
    const total = this.elapsedSeconds();
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  });

  totalSetsCount = computed(() =>
    this.exerciseBlocks().reduce((acc, ex) => acc + ex.sets.length, 0)
  );

  completedSetsCount = computed(() =>
    this.exerciseBlocks().reduce(
      (acc, ex) => acc + ex.sets.filter(s => s.completed).length, 0
    )
  );

  completionPercentage = computed(() => {
    const total = this.totalSetsCount();
    if (total === 0) return 0;
    return Math.round((this.completedSetsCount() / total) * 100);
  });

  totalLoggedVolume = computed(() =>
    this.exerciseBlocks().reduce((workoutAcc, ex) => {
      const exVolume = ex.sets.reduce((setAcc, s) => {
        if (!s.completed) return setAcc;
        const weight = s.actualWeight ?? s.ghostWeight;
        const reps = s.actualReps ?? s.ghostReps;
        return setAcc + weight * reps;
      }, 0);
      return workoutAcc + exVolume;
    }, 0)
  );

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.stopTimer());

    this.route.paramMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const id = params.get('id');
        if (id) {
          this.fetchWorkoutSession(id);
        } else {
          this.router.navigate(['/workouts']);
        }
      });
  }

  private fetchWorkoutSession(id: string): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const svc = this.workoutService as unknown as {
      getWorkoutById?: (workoutId: string) => ReturnType<WorkoutService['getAllWorkouts']>;
      getAllWorkouts: WorkoutService['getAllWorkouts'];
    };

    if (typeof svc.getWorkoutById === 'function') {
      svc.getWorkoutById(id)
        .pipe(finalize(() => this.isLoading.set(false)))
        .subscribe({
          next: (res: any) => this.hydrateWorkoutState(res.data ?? res),
          error: () => this.fallbackLoadFromList(id)
        });
    } else {
      this.fallbackLoadFromList(id);
    }
  }

  private fallbackLoadFromList(id: string): void {
    this.workoutService
      .getAllWorkouts(0, 100, 'date,desc')
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: response => {
          const found = response.data.content.find(w => String(w.id) === String(id));
          if (found) {
            this.hydrateWorkoutState(found);
          } else {
            this.errorMessage.set('Workout session could not be found.');
          }
        },
        error: () => this.errorMessage.set('Failed to load this workout from the server.')
      });
  }

  private hydrateWorkoutState(workoutData: WorkoutResponse): void {
    this.workout.set(workoutData);
    const isAlreadyCompleted = workoutData.status === 'COMPLETED';

    const rawExercises = workoutData.exercises || [];

    const blocks: ExecutionExerciseBlock[] = rawExercises.map((ex, idx) => {
      const setCount = Math.max(1, ex.sets || 3);
      const ghostReps = ex.reps || 10;
      const ghostWeight = ex.weight ?? 60;

      const setRows: ExecutionSetRow[] = Array.from({ length: setCount }, (_, sIdx) => ({
        setNumber: sIdx + 1,
        ghostWeight,
        ghostReps,
        actualWeight: isAlreadyCompleted ? ghostWeight : null,
        actualReps: isAlreadyCompleted ? ghostReps : null,
        completed: isAlreadyCompleted
      }));

      return {
        id: ex.id || `ex-${idx}-${Date.now()}`,
        name: ex.name,
        targetSets: setCount,
        targetReps: ghostReps,
        targetWeight: ghostWeight,
        exerciseOrder: ex.exerciseOrder,
        sets: setRows
      };
    });

    // Ensure they are sorted by exerciseOrder just in case
    blocks.sort((a, b) => a.exerciseOrder - b.exerciseOrder);
    this.exerciseBlocks.set(blocks);

    if (workoutData.status === 'IN_PROGRESS') {
      this.startTimer();
    } else {
      this.stopTimer();
    }
  }

  onSetWeightInput(exerciseId: string, setIndex: number, rawValue: string): void {
    const parsed = rawValue.trim() === '' ? null : Number(rawValue);
    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId) return block;
        const updatedSets = block.sets.map((s, idx) =>
          idx === setIndex ? { ...s, actualWeight: parsed !== null && !isNaN(parsed) ? parsed : null } : s
        );
        return { ...block, sets: updatedSets };
      })
    );
  }

  onSetRepsInput(exerciseId: string, setIndex: number, rawValue: string): void {
    const parsed = rawValue.trim() === '' ? null : Number(rawValue);
    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId) return block;
        const updatedSets = block.sets.map((s, idx) =>
          idx === setIndex ? { ...s, actualReps: parsed !== null && !isNaN(parsed) ? parsed : null } : s
        );
        return { ...block, sets: updatedSets };
      })
    );
  }

  toggleSetCompletion(exerciseId: string, setIndex: number): void {
    if (this.workout()?.status === 'PLANNED') {
      this.startSession();
    }

    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId) return block;
        const updatedSets = block.sets.map((setRow, idx) => {
          if (idx !== setIndex) return setRow;
          const nextCompleted = !setRow.completed;
          return {
            ...setRow,
            completed: nextCompleted,
            actualWeight: nextCompleted ? (setRow.actualWeight ?? setRow.ghostWeight) : setRow.actualWeight,
            actualReps: nextCompleted ? (setRow.actualReps ?? setRow.ghostReps) : setRow.actualReps
          };
        });
        return { ...block, sets: updatedSets };
      })
    );
  }

  acceptAllGhostSets(exerciseId: string): void {
    if (this.workout()?.status === 'PLANNED') {
      this.startSession();
    }

    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId) return block;
        const updatedSets = block.sets.map(s => ({
          ...s,
          actualWeight: s.actualWeight ?? s.ghostWeight,
          actualReps: s.actualReps ?? s.ghostReps,
          completed: true
        }));
        return { ...block, sets: updatedSets };
      })
    );
  }

  addSetToExercise(exerciseId: string): void {
    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId) return block;
        const lastSet = block.sets[block.sets.length - 1];
        const nextSet: ExecutionSetRow = {
          setNumber: block.sets.length + 1,
          ghostWeight: lastSet ? (lastSet.actualWeight ?? lastSet.ghostWeight) : block.targetWeight,
          ghostReps: lastSet ? (lastSet.actualReps ?? lastSet.ghostReps) : block.targetReps,
          actualWeight: null,
          actualReps: null,
          completed: false
        };
        return {
          ...block,
          targetSets: block.sets.length + 1,
          sets: [...block.sets, nextSet]
        };
      })
    );
  }

  removeSetFromExercise(exerciseId: string, setIndex: number): void {
    this.exerciseBlocks.update(blocks =>
      blocks.map(block => {
        if (block.id !== exerciseId || block.sets.length <= 1) return block;
        const filtered = block.sets
          .filter((_, idx) => idx !== setIndex)
          .map((s, idx) => ({ ...s, setNumber: idx + 1 }));
        return {
          ...block,
          targetSets: filtered.length,
          sets: filtered
        };
      })
    );
  }

  submitNewExercise(): void {
    const name = this.newExerciseName().trim();
    if (!name) return;

    const setsCount = Math.max(1, this.newExerciseSets() || 3);
    const repsCount = Math.max(1, this.newExerciseReps() || 10);
    const weightVal = Math.max(0, this.newExerciseWeight() || 0);

    const newOrder = this.exerciseBlocks().length; // Append to the end

    const newBlock: ExecutionExerciseBlock = {
      id: `ex-custom-${Date.now()}`,
      name,
      targetSets: setsCount,
      targetReps: repsCount,
      targetWeight: weightVal,
      exerciseOrder: newOrder,
      sets: Array.from({ length: setsCount }, (_, idx) => ({
        setNumber: idx + 1,
        ghostWeight: weightVal,
        ghostReps: repsCount,
        actualWeight: null,
        actualReps: null,
        completed: false
      }))
    };

    this.exerciseBlocks.update(prev => [...prev, newBlock]);
    this.newExerciseName.set('');
    this.showAddExercisePanel.set(false);
  }

  startSession(): void {
    const current = this.workout();
    if (!current) return;
    this.workout.set({ ...current, status: 'IN_PROGRESS' });
    this.startTimer();
    this.persistSessionState('IN_PROGRESS');
  }

  toggleTimerPause(): void {
    if (this.isTimerRunning()) {
      this.stopTimer();
    } else {
      this.startTimer();
    }
  }

  finishWorkout(): void {
    const current = this.workout();
    if (!current) return;

    this.exerciseBlocks.update(blocks =>
      blocks.map(b => ({
        ...b,
        sets: b.sets.map(s => ({
          ...s,
          actualWeight: s.actualWeight ?? s.ghostWeight,
          actualReps: s.actualReps ?? s.ghostReps,
          completed: true
        }))
      }))
    );

    this.stopTimer();
    this.workout.set({ ...current, status: 'COMPLETED' });
    this.persistSessionState('COMPLETED');
  }

  private persistSessionState(nextStatus: WorkoutStatus): void {
    const current = this.workout();
    if (!current) return;

    const updatedExercises: ExerciseRequest[] = this.exerciseBlocks().map(b => {
      const representativeWeight = b.sets[0]?.actualWeight ?? b.sets[0]?.ghostWeight ?? b.targetWeight;
      const representativeReps = b.sets[0]?.actualReps ?? b.sets[0]?.ghostReps ?? b.targetReps;

      return {
        id: b.id.startsWith('ex-custom-') ? undefined : b.id, // Omit ID if it's a newly added ad-hoc exercise
        name: b.name,
        sets: b.sets.length,
        reps: representativeReps,
        weight: representativeWeight,
        exerciseOrder: b.exerciseOrder
      };
    });

    const svc = this.workoutService as unknown as {
      updateWorkout?: (id: string, body: any) => any;
    };

    if (typeof svc.updateWorkout === 'function') {
      this.isSaving.set(true);
      svc.updateWorkout(current.id, {
        ...current,
        status: nextStatus,
        exercises: updatedExercises
      })
        .pipe(finalize(() => this.isSaving.set(false)))
        .subscribe({
          error: () => console.warn('Session state updated locally; backend sync pending.')
        });
    }
  }

  private startTimer(): void {
    if (this.timerIntervalId) return;
    this.isTimerRunning.set(true);
    this.timerIntervalId = setInterval(() => {
      this.elapsedSeconds.update(s => s + 1);
    }, 1000);
  }

  private stopTimer(): void {
    this.isTimerRunning.set(false);
    if (this.timerIntervalId) {
      clearInterval(this.timerIntervalId);
      this.timerIntervalId = null;
    }
  }

  getStatusConfig(status: WorkoutStatus): { icon: IconName; label: string; tone: string } {
    switch (status) {
      case 'PLANNED':
        return { icon: 'planned', label: 'Upcoming', tone: 'status-upcoming' };
      case 'IN_PROGRESS':
        return { icon: 'in-progress', label: 'In progress', tone: 'status-in-progress' };
      case 'COMPLETED':
        return { icon: 'completed', label: 'Done', tone: 'status-completed' };
      case 'SKIPPED':
        return { icon: 'skipped', label: 'Skipped', tone: 'status-skipped' };
    }
  }
}