import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';

import { CatalogExercise, MuscleGroup } from '../../../core/models/exercise-catalog.model';
import {
  ProgramPhaseResponse,
  ProgramResponse,
  RoutineResponse,
} from '../../../core/models/program.model';
import { BuilderExerciseDraft, WorkoutStartMode } from '../../../core/models/workout-builder.model';
import { ExerciseRequest, WorkoutRequest, WorkoutStatus } from '../../../core/models/workout.model';
import { ExerciseCatalogService } from '../../../core/services/exercise-catalog.service';
import { ProgramService } from '../../../core/services/program.service';
import { WorkoutService } from '../../../core/services/workout.service';
import { IconComponent } from '../../../shared/ui/icon/icon.component';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

interface CatalogGroup {
  group: MuscleGroup;
  items: readonly CatalogExercise[];
}

const MUSCLE_GROUP_ORDER: readonly MuscleGroup[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Legs',
  'Arms',
  'Core',
];

const DEFAULT_SESSION_NAME = 'Workout';

// ==========================================================================
// BLOCK 1: Component Metadata & Dependencies
// ==========================================================================
@Component({
  selector: 'app-workout-builder',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    IconComponent,
    MatCardModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './workout-builder.component.html',
  styleUrl: './workout-builder.component.scss',
})
export class WorkoutBuilderComponent implements OnInit {
  private readonly workoutService = inject(WorkoutService);
  private readonly programService = inject(ProgramService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly catalogService = inject(ExerciseCatalogService);

  // --- Start mode: empty or from a real routine ---
  public readonly startMode = signal<WorkoutStartMode>('empty');

  // --- Session identity ---
  public readonly sessionName = signal<string>(DEFAULT_SESSION_NAME);
  public readonly sessionDate = signal<string>(this.toLocalDateTimeInputValue(new Date()));

  // --- Exercise drafts ---
  public readonly exercises = signal<BuilderExerciseDraft[]>([this.createEmptyDraft()]);

  // --- Real program / routine selector (routine mode) ---
  public readonly programs = signal<readonly ProgramResponse[]>([]);
  public readonly programsLoading = signal<boolean>(false);
  public readonly programsError = signal<string | null>(null);
  public readonly selectedProgramId = signal<string | null>(null);
  public readonly selectedPhaseId = signal<string | null>(null);
  public readonly selectedRoutineId = signal<string | null>(null);

  // --- Exercise picker state ---
  public readonly pickerOpen = signal<boolean>(false);
  public readonly pickerQuery = signal<string>('');
  public readonly pickerReplaceUid = signal<string | null>(null);

  // --- Submission state ---
  public readonly isSubmitting = signal<boolean>(false);
  public readonly errorMessage = signal<string | null>(null);

  // ==========================================================================
  // BLOCK 2: Derived Selectors
  // ==========================================================================
  public readonly selectedProgram = computed<ProgramResponse | null>(() => {
    const id = this.selectedProgramId();
    return id ? this.programs().find((program) => program.id === id) ?? null : null;
  });

  public readonly programPhases = computed<readonly ProgramPhaseResponse[]>(() => {
    const program = this.selectedProgram();
    if (!program) return [];
    return [...(program.phases ?? [])].sort((a, b) => a.phaseOrder - b.phaseOrder);
  });

  public readonly selectedPhase = computed<ProgramPhaseResponse | null>(() => {
    const id = this.selectedPhaseId();
    if (!id) return null;
    return this.programPhases().find((phase) => phase.id === id) ?? null;
  });

  public readonly phaseRoutines = computed<readonly RoutineResponse[]>(() => {
    const phase = this.selectedPhase();
    if (!phase) return [];
    return [...(phase.routines ?? [])].sort((a, b) => a.dayNumber - b.dayNumber);
  });

  public readonly selectedRoutine = computed<RoutineResponse | null>(() => {
    const id = this.selectedRoutineId();
    if (!id) return null;
    return this.phaseRoutines().find((routine) => routine.id === id) ?? null;
  });

  // Quick picks read from the cached PostgreSQL catalog signal.
  public readonly quickPicks = computed<readonly CatalogExercise[]>(() =>
    this.catalogService.exercises().slice(0, 8)
  );

  // Catalog filtered by the picker search, grouped by muscle group.
  public readonly pickerGroups = computed<CatalogGroup[]>(() => {
    const query = this.pickerQuery().trim().toLowerCase();
    const matches = this.catalogService.exercises().filter((item) => {
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.muscleGroup.toLowerCase().includes(query) ||
        item.equipment.toLowerCase().includes(query)
      );
    });

    return MUSCLE_GROUP_ORDER.map((group) => ({
      group,
      items: matches.filter((item) => item.muscleGroup === group),
    })).filter((entry) => entry.items.length > 0);
  });

  // ==========================================================================
  // BLOCK 3: Computed Telemetry & Validation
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
  // BLOCK 4: Lifecycle & Start-Mode / Routine Handlers
  // ==========================================================================
  public ngOnInit(): void {
    this.catalogService.loadCatalog().subscribe({
      error: (err) => {
        this.errorMessage.set(
          err?.error?.message ?? 'Unable to load exercise catalog from server.'
        );
      },
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params.get('start') === 'routine') {
        this.startMode.set('routine');
        this.loadPrograms();
      } else {
        this.startMode.set('empty');
      }
    });
  }

  public setStartMode(mode: WorkoutStartMode): void {
    this.startMode.set(mode);
    if (mode === 'routine' && this.programs().length === 0 && !this.programsLoading()) {
      this.loadPrograms();
    }
  }

  public loadPrograms(): void {
    if (this.programsLoading()) return;
    this.programsLoading.set(true);
    this.programsError.set(null);

    this.programService
      .getAllPrograms(0, 50, 'name,asc')
      .pipe(finalize(() => this.programsLoading.set(false)))
      .subscribe({
        next: (response) => this.programs.set(response.data.content ?? []),
        error: (err) => {
          this.programsError.set(err?.error?.message ?? 'Failed to load your programs.');
        },
      });
  }

  public selectProgram(programId: string): void {
    this.selectedProgramId.set(programId || null);
    this.selectedPhaseId.set(null);
    this.selectedRoutineId.set(null);
  }

  public selectPhase(phaseId: string): void {
    this.selectedPhaseId.set(phaseId || null);
    this.selectedRoutineId.set(null);
  }

  public selectRoutine(routineId: string): void {
    this.selectedRoutineId.set(routineId || null);
    const routine = this.selectedRoutine();
    if (!routine) return;

    if (!this.sessionName().trim() || this.sessionName().trim() === DEFAULT_SESSION_NAME) {
      this.sessionName.set(routine.name);
    }

    const drafts = [...(routine.routineExercises ?? [])]
      .sort((a, b) => a.exerciseOrder - b.exerciseOrder)
      .map((exercise) => ({
        uid: this.generateUid(),
        name: exercise.name,
        sets: exercise.targetSets,
        reps: exercise.targetReps,
        weight: 0,
      }));

    this.exercises.set(drafts);
  }

  // ==========================================================================
  // BLOCK 5: Exercise Picker
  // ==========================================================================
  public openPicker(): void {
    this.pickerReplaceUid.set(null);
    this.pickerQuery.set('');
    this.pickerOpen.set(true);
  }

  public openPickerForReplace(uid: string): void {
    this.pickerReplaceUid.set(uid);
    this.pickerQuery.set('');
    this.pickerOpen.set(true);
  }

  public closePicker(): void {
    this.pickerOpen.set(false);
    this.pickerReplaceUid.set(null);
    this.pickerQuery.set('');
  }

  public onPickerQueryInput(value: string): void {
    this.pickerQuery.set(value);
  }

  public chooseCatalogExercise(item: CatalogExercise): void {
    const replaceUid = this.pickerReplaceUid();
    if (replaceUid) {
      this.exercises.update((list) =>
        list.map((ex) =>
          ex.uid === replaceUid
            ? { ...ex, name: item.name, sets: item.defaultSets, reps: item.defaultReps }
            : ex
        )
      );
      this.closePicker();
      return;
    }

    this.addExercise({
      name: item.name,
      sets: item.defaultSets,
      reps: item.defaultReps,
      weight: 0,
    });
    this.closePicker();
  }

  public addCustomFromPicker(): void {
    this.closePicker();
    this.addBlankExercise();
  }

  public addQuickExercise(item: CatalogExercise): void {
    this.addExercise({
      name: item.name,
      sets: item.defaultSets,
      reps: item.defaultReps,
      weight: 0,
    });
  }

  // ==========================================================================
  // BLOCK 6: Movement Mutations & Reordering
  // ==========================================================================
  public addBlankExercise(): void {
    this.addExercise({ name: '', sets: 3, reps: 10, weight: 0 });
  }

  private addExercise(draft: Omit<BuilderExerciseDraft, 'uid'>): void {
    const newDraft: BuilderExerciseDraft = { uid: this.generateUid(), ...draft };
    this.exercises.update((list) => {
      // If there is a single untouched blank row, replace it cleanly.
      if (list.length === 1 && !list[0].name.trim() && list[0].weight === 0) {
        return [newDraft];
      }
      return [...list, newDraft];
    });
    this.focusNode(newDraft.uid);
  }

  public updateExerciseName(uid: string, name: string): void {
    this.exercises.update((list) => list.map((ex) => (ex.uid === uid ? { ...ex, name } : ex)));
  }

  public updateExerciseNumber(
    uid: string,
    field: 'sets' | 'reps' | 'weight',
    rawValue: string
  ): void {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;

    const sanitized =
      field === 'weight' ? Math.max(0, parsed) : Math.max(1, Math.floor(parsed));

    this.exercises.update((list) =>
      list.map((ex) => (ex.uid === uid ? { ...ex, [field]: sanitized } : ex))
    );
  }

  public adjustExerciseNumber(
    uid: string,
    field: 'sets' | 'reps' | 'weight',
    delta: number
  ): void {
    this.exercises.update((list) =>
      list.map((ex) => {
        if (ex.uid !== uid) return ex;
        const next = (ex[field] ?? 0) + delta;
        const value = field === 'weight' ? Math.max(0, next) : Math.max(1, next);
        return { ...ex, [field]: value };
      })
    );
  }

  public moveExercise(index: number, delta: -1 | 1): void {
    const targetIndex = index + delta;
    this.exercises.update((list) => {
      if (targetIndex < 0 || targetIndex >= list.length) return list;
      const copy = [...list];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIndex, 0, moved);
      return copy;
    });
  }

  public removeExercise(uid: string): void {
    this.exercises.update((list) => list.filter((ex) => ex.uid !== uid));
  }

  // ==========================================================================
  // BLOCK 7: Payload Mapping & Persistence Submission
  // ==========================================================================
  public submitWorkout(status: WorkoutStatus): void {
    if (!this.isFormValid() || this.isSubmitting()) return;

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
        this.errorMessage.set(err?.error?.message ?? 'Failed to save workout session.');
      },
    });
  }

  private buildWorkoutRequest(status: WorkoutStatus): WorkoutRequest {
    const useRoutine = this.startMode() === 'routine';
    const routine = useRoutine ? this.selectedRoutine() : null;
    const phase = useRoutine ? this.selectedPhase() : null;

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
      routineId: routine?.id ?? null,
      phaseId: routine ? phase?.id ?? null : null,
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

  private focusNode(uid: string): void {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-focus-uid="${uid}"]`);
      if (!el) return;
      el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      el.focus?.();
    }, 0);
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
