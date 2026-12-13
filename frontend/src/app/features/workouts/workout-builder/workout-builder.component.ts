import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { CatalogExercise } from '../../../core/models/exercise-catalog.model';
import {
  BuilderExerciseDraft,
  RoutineBlueprintPreset,
  WorkoutCreationMode,
} from '../../../core/models/workout-builder.model';
import { ExerciseRequest, WorkoutRequest, WorkoutStatus } from '../../../core/models/workout.model';
import { ExerciseCatalogService } from '../../../core/services/exercise-catalog.service';
import { WorkoutService } from '../../../core/services/workout.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { NeuButtonComponent } from '../../../shared/ui/neu-button/neu-button.component';

// ==========================================================================
// BLOCK 1: Component Metadata & Dependencies
// ==========================================================================
@Component({
  selector: 'app-workout-builder',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent, NeuButtonComponent],
  templateUrl: './workout-builder.component.html',
  styleUrl: './workout-builder.component.scss',
})
export class WorkoutBuilderComponent implements OnInit {
  // ==========================================================================
  // BLOCK 2: Injected Services & Reactive State Signals
  // ==========================================================================
  private readonly workoutService = inject(WorkoutService);
  private readonly router = inject(Router);
  protected readonly catalogService = inject(ExerciseCatalogService);

  public readonly creationMode = signal<WorkoutCreationMode>('routine');
  public readonly sessionName = signal<string>('');
  public readonly sessionDate = signal<string>(this.toLocalDateTimeInputValue(new Date()));
  public readonly selectedBlueprintId = signal<string | null>(null);
  public readonly exercises = signal<BuilderExerciseDraft[]>([
    this.createEmptyDraft(),
  ]);

  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // Quick-insert bar reads directly from the cached PostgreSQL catalog signal
  public readonly quickCatalog = computed<readonly CatalogExercise[]>(() =>
    this.catalogService.exercises()
  );

  // Replace placeholder UUIDs with real routine/phase UUIDs from your backend/store
  public readonly routineBlueprints: readonly RoutineBlueprintPreset[] = [
    {
      id: 'upper-a',
      routineId: '00000000-0000-0000-0000-000000000001',
      phaseId: '00000000-0000-0000-0000-000000000010',
      name: 'Upper Power A',
      focus: 'Compound Push & Pull',
      exercises: [
        { name: 'Barbell Bench Press', sets: 4, reps: 6, weight: 0 },
        { name: 'Pendlay Barbell Row', sets: 4, reps: 8, weight: 0 },
        { name: 'Overhead Barbell Press', sets: 3, reps: 8, weight: 0 },
      ],
    },
    {
      id: 'lower-a',
      routineId: '00000000-0000-0000-0000-000000000002',
      phaseId: '00000000-0000-0000-0000-000000000010',
      name: 'Lower Strength A',
      focus: 'Squat & Hinge',
      exercises: [
        { name: 'Barbell Back Squat', sets: 4, reps: 6, weight: 0 },
        { name: 'Romanian Deadlift', sets: 3, reps: 8, weight: 0 },
        { name: 'Leg Press', sets: 3, reps: 10, weight: 0 },
      ],
    },
  ];

  // ==========================================================================
  // BLOCK 3: Computed Telemetry & Validation Selectors
  // ==========================================================================
  public readonly totalSetsCount = computed<number>(() =>
    this.exercises().reduce((sum, ex) => sum + (Number.isFinite(ex.sets) ? ex.sets : 0), 0)
  );

  public readonly projectedVolume = computed<number>(() =>
    this.exercises().reduce((sum, ex) => {
      const sets = Number.isFinite(ex.sets) ? ex.sets : 0;
      const reps = Number.isFinite(ex.reps) ? ex.reps : 0;
      const weight = Number.isFinite(ex.weight) ? ex.weight : 0;
      return sum + sets * reps * weight;
    }, 0)
  );

  public readonly isFormValid = computed<boolean>(() => {
    const hasTitle = this.sessionName().trim().length > 0;
    const hasDate = this.sessionDate().trim().length > 0;
    const validExercises = this.exercises().filter(
      (ex) => ex.name.trim().length > 0 && ex.sets >= 1 && ex.reps >= 1 && ex.weight >= 0
    );
    return hasTitle && hasDate && validExercises.length > 0;
  });

  // ==========================================================================
  // BLOCK 4: Lifecycle & Mode / Blueprint Handlers
  // ==========================================================================
  public ngOnInit(): void {
    this.catalogService.loadCatalog().subscribe({
      error: (err) => {
        this.errorMessage.set(
          err?.error?.message ?? 'Unable to load exercise catalog from server.'
        );
      },
    });
  }

  public setCreationMode(mode: WorkoutCreationMode): void {
    this.creationMode.set(mode);
    if (mode !== 'routine') {
      this.selectedBlueprintId.set(null);
    }
  }

  public applyBlueprint(blueprint: RoutineBlueprintPreset): void {
    this.selectedBlueprintId.set(blueprint.id);
    if (!this.sessionName().trim()) {
      this.sessionName.set(blueprint.name);
    }
    this.exercises.set(
      blueprint.exercises.map((item) => ({
        uid: this.generateUid(),
        name: item.name,
        sets: item.sets,
        reps: item.reps,
        weight: item.weight,
      }))
    );
  }

  // ==========================================================================
  // BLOCK 5: Movement Matrix Mutations & Reordering
  // ==========================================================================
  public addBlankExercise(): void {
    this.exercises.update((list) => [...list, this.createEmptyDraft()]);
  }

  public addQuickExercise(item: CatalogExercise): void {
    const draft: BuilderExerciseDraft = {
      uid: this.generateUid(),
      name: item.name,
      sets: item.defaultSets,
      reps: item.defaultReps,
      weight: 0,
    };

    this.exercises.update((list) => {
      // If there is a single untouched blank row, replace it cleanly
      if (
        list.length === 1 &&
        !list[0].name.trim() &&
        list[0].weight === 0
      ) {
        return [draft];
      }
      return [...list, draft];
    });
  }

  public updateExerciseName(uid: string, name: string): void {
    this.exercises.update((list) =>
      list.map((ex) => (ex.uid === uid ? { ...ex, name } : ex))
    );
  }

  public updateExerciseNumber(
    uid: string,
    field: 'sets' | 'reps' | 'weight',
    rawValue: string
  ): void {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      return;
    }

    const sanitized =
      field === 'weight'
        ? Math.max(0, parsed)
        : Math.max(1, Math.floor(parsed));

    this.exercises.update((list) =>
      list.map((ex) => (ex.uid === uid ? { ...ex, [field]: sanitized } : ex))
    );
  }

  public moveExercise(index: number, delta: -1 | 1): void {
    const targetIndex = index + delta;
    this.exercises.update((list) => {
      if (targetIndex < 0 || targetIndex >= list.length) {
        return list;
      }
      const copy = [...list];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  }

  public removeExercise(uid: string): void {
    this.exercises.update((list) => {
      if (list.length <= 1) {
        return list;
      }
      return list.filter((ex) => ex.uid !== uid);
    });
  }

  // ==========================================================================
  // BLOCK 6: Payload Mapping & Persistence Submission
  // ==========================================================================
  public submitWorkout(status: WorkoutStatus): void {
    if (!this.isFormValid() || this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const payload = this.buildWorkoutRequest(status);

    this.workoutService.logWorkout(payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        const createdId = res?.data?.id;
        if (status === 'IN_PROGRESS' && createdId) {
          this.router.navigate(['/workouts', createdId, 'execute']);
        } else {
          this.router.navigate(['/workouts']);
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.message ?? 'Failed to save workout session.'
        );
      },
    });
  }

  private buildWorkoutRequest(status: WorkoutStatus): WorkoutRequest {
    const mode = this.creationMode();
    const activeBlueprint =
      mode === 'routine'
        ? this.routineBlueprints.find((bp) => bp.id === this.selectedBlueprintId()) ?? null
        : null;

    const exerciseDtos: ExerciseRequest[] = this.exercises()
      .filter((ex) => ex.name.trim().length > 0)
      .map((ex, idx) => ({
        name: ex.name.trim(),
        sets: ex.sets,
        reps: ex.reps,
        weight: ex.weight,
        exerciseOrder: idx + 1,
      }));

    return {
      name: this.sessionName().trim(),
      date: new Date(this.sessionDate()).toISOString(),
      routineId: activeBlueprint ? activeBlueprint.routineId : null,
      phaseId: mode === 'routine' || mode === 'adhoc' ? activeBlueprint?.phaseId ?? null : null,
      status,
      exercises: exerciseDtos,
    };
  }

  private createEmptyDraft(): BuilderExerciseDraft {
    return {
      uid: this.generateUid(),
      name: '',
      sets: 3,
      reps: 10,
      weight: 0,
    };
  }

  private generateUid(): string {
    return typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  private toLocalDateTimeInputValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = date.getFullYear();
    const month = pad(date.getMonth() + 1);
    const day = pad(date.getDate());
    const hours = pad(date.getHours());
    const minutes = pad(date.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }
}