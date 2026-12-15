import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { ExerciseCatalogService } from '../../../core/services/exercise-catalog.service';
import { ProgramService } from '../../../core/services/program.service';
import {
    ProgramRequest,
    ProgramResponse
} from '../../../core/models/program.model';
import { CatalogExercise, MuscleGroup } from '../../../core/models/exercise-catalog.model';
import { IconComponent } from '../../../shared/ui/icon/icon.component';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

// ==========================================================================
// BLOCK 1: Client-Side Draft Tree
// Each node keeps a stable `uid` for Angular tracking and an optional server
// `id`. Server IDs are echoed back on save so the backend diff/merge engine
// updates rows in place instead of recreating the whole hierarchy.
// ==========================================================================
interface ExerciseDraft {
    uid: string;
    id?: string;
    name: string;
    targetSets: number;
    targetReps: number;
}

interface RoutineDraft {
    uid: string;
    id?: string;
    name: string;
    dayNumber: number;
    exercises: ExerciseDraft[];
}

interface PhaseDraft {
    uid: string;
    id?: string;
    name: string;
    expanded: boolean;
    routines: RoutineDraft[];
}

// Where the exercise picker is currently anchored. When `exerciseUid` is set
// the picker replaces that row; otherwise it appends a new exercise.
interface PickerTarget {
    phaseUid: string;
    routineUid: string;
    exerciseUid?: string;
}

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
    'Core'
];

@Component({
    selector: 'app-program-builder',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        IconComponent,
        MatCardModule,
        MatButtonModule,
        MatFormFieldModule,
        MatInputModule,
        MatCheckboxModule,
        MatProgressSpinnerModule
    ],
    templateUrl: './program-builder.component.html',
    styleUrls: ['./program-builder.component.scss']
})
export class ProgramBuilderComponent implements OnInit {
    private readonly programService = inject(ProgramService);
    private readonly catalogService = inject(ExerciseCatalogService);
    private readonly authService = inject(AuthService);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);

    // --- Program metadata ---
    programId = signal<string | null>(null);
    programName = signal<string>('');
    programDescription = signal<string>('');
    isTemplate = signal<boolean>(false);

    // --- Draft tree ---
    phases = signal<PhaseDraft[]>(this.createDefaultPhases());

    // --- UI state ---
    isLoading = signal<boolean>(false);
    isSaving = signal<boolean>(false);
    loadError = signal<string | null>(null);
    saveError = signal<string | null>(null);
    successMessage = signal<string | null>(null);

    // --- Exercise picker state ---
    pickerTarget = signal<PickerTarget | null>(null);
    pickerQuery = signal<string>('');

    // --- Derived state ---
    readonly isEditMode = computed(() => this.programId() !== null);
    readonly canPublishTemplate = computed(() => this.authService.currentUser()?.role === 'ADMIN');

    // A handful of common movements for one-click insertion.
    readonly quickPicks = computed(() => this.catalogService.exercises().slice(0, 7));

    // Catalog filtered by the picker search, grouped by muscle group.
    readonly pickerGroups = computed<CatalogGroup[]>(() => {
        const query = this.pickerQuery().trim().toLowerCase();
        const matches = this.catalogService.exercises().filter(item => {
            if (!query) return true;
            return (
                item.name.toLowerCase().includes(query) ||
                item.muscleGroup.toLowerCase().includes(query) ||
                item.equipment.toLowerCase().includes(query)
            );
        });

        return MUSCLE_GROUP_ORDER
            .map(group => ({
                group,
                items: matches.filter(item => item.muscleGroup === group)
            }))
            .filter(entry => entry.items.length > 0);
    });

    readonly phaseCount = computed(() => this.phases().length);
    readonly routineCount = computed(() =>
        this.phases().reduce((total, phase) => total + phase.routines.length, 0)
    );
    readonly exerciseCount = computed(() =>
        this.phases().reduce(
            (total, phase) =>
                total + phase.routines.reduce((sum, routine) => sum + routine.exercises.length, 0),
            0
        )
    );
    readonly totalSetCount = computed(() =>
        this.phases().reduce(
            (total, phase) =>
                total +
                phase.routines.reduce(
                    (sum, routine) =>
                        sum + routine.exercises.reduce((acc, exercise) => acc + exercise.targetSets, 0),
                    0
                ),
            0
        )
    );

    readonly validationErrors = computed<string[]>(() => {
        const errors: string[] = [];

        if (!this.programName().trim()) {
            errors.push('Program name is required.');
        }
        if (this.phases().length === 0) {
            errors.push('Add at least one stage.');
        }

        this.phases().forEach((phase, phaseIndex) => {
            const phaseLabel = `Stage ${phaseIndex + 1}`;
            if (!phase.name.trim()) {
                errors.push(`${phaseLabel}: name is required.`);
            }
            if (phase.routines.length === 0) {
                errors.push(`${phaseLabel}: add at least one day.`);
            }

            phase.routines.forEach((routine, routineIndex) => {
                const routineLabel = `${phaseLabel} · Day ${routineIndex + 1}`;
                if (!routine.name.trim()) {
                    errors.push(`${routineLabel}: name is required.`);
                }
                if (routine.dayNumber < 1) {
                    errors.push(`${routineLabel}: day number must be at least 1.`);
                }
                if (routine.exercises.length === 0) {
                    errors.push(`${routineLabel}: add at least one exercise.`);
                }

                routine.exercises.forEach((exercise, exerciseIndex) => {
                    const exerciseLabel = `${routineLabel} · Exercise ${exerciseIndex + 1}`;
                    if (!exercise.name.trim()) {
                        errors.push(`${exerciseLabel}: name is required.`);
                    }
                    if (exercise.targetSets < 1) {
                        errors.push(`${exerciseLabel}: sets must be at least 1.`);
                    }
                    if (exercise.targetReps < 1) {
                        errors.push(`${exerciseLabel}: reps must be at least 1.`);
                    }
                });
            });
        });

        return errors;
    });

    readonly isValid = computed(() => this.validationErrors().length === 0);

    ngOnInit(): void {
        this.catalogService.loadCatalog().subscribe({ error: () => undefined });

        this.route.paramMap
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(params => {
                const id = params.get('id');
                if (id) {
                    // Skip the reload when we just created this program and already hydrated it.
                    if (id === this.programId()) return;
                    this.loadProgram(id);
                } else {
                    this.resetDraft();
                }
            });
    }

    // ==========================================================================
    // BLOCK 2: Load / Hydrate / Reset
    // ==========================================================================
    private loadProgram(id: string): void {
        this.isLoading.set(true);
        this.loadError.set(null);
        this.saveError.set(null);
        this.successMessage.set(null);

        this.programService
            .getProgramById(id)
            .pipe(finalize(() => this.isLoading.set(false)))
            .subscribe({
                next: response => this.hydrateFromResponse(response.data),
                error: (error: HttpErrorResponse) => {
                    this.loadError.set(
                        error.error?.message ?? 'Failed to load this program.'
                    );
                }
            });
    }

    private hydrateFromResponse(program: ProgramResponse): void {
        this.programId.set(program.id);
        this.programName.set(program.name ?? '');
        this.programDescription.set(program.description ?? '');
        this.isTemplate.set(!!program.isTemplate);

        const phases: PhaseDraft[] = (program.phases ?? [])
            .slice()
            .sort((a, b) => a.phaseOrder - b.phaseOrder)
            .map(phase => ({
                uid: this.newUid(),
                id: phase.id,
                name: phase.name ?? '',
                expanded: true,
                routines: (phase.routines ?? [])
                    .slice()
                    .sort((a, b) => a.dayNumber - b.dayNumber)
                    .map(routine => ({
                        uid: this.newUid(),
                        id: routine.id,
                        name: routine.name ?? '',
                        dayNumber: routine.dayNumber ?? 1,
                        exercises: (routine.routineExercises ?? [])
                            .slice()
                            .sort((a, b) => a.exerciseOrder - b.exerciseOrder)
                            .map(exercise => ({
                                uid: this.newUid(),
                                id: exercise.id,
                                name: exercise.name ?? '',
                                targetSets: exercise.targetSets ?? 3,
                                targetReps: exercise.targetReps ?? 10
                            }))
                    }))
            }));

        this.phases.set(phases.length > 0 ? phases : this.createDefaultPhases());
    }

    private resetDraft(): void {
        this.programId.set(null);
        this.programName.set('');
        this.programDescription.set('');
        this.isTemplate.set(false);
        this.phases.set(this.createDefaultPhases());
        this.loadError.set(null);
        this.saveError.set(null);
        this.successMessage.set(null);
        this.closePicker();
    }

    private createDefaultPhases(): PhaseDraft[] {
        return [
            {
                uid: this.newUid(),
                name: 'Stage 1',
                expanded: true,
                routines: [
                    {
                        uid: this.newUid(),
                        name: 'Day 1',
                        dayNumber: 1,
                        exercises: []
                    }
                ]
            }
        ];
    }

    // ==========================================================================
    // BLOCK 3: Metadata & Phase Mutations
    // ==========================================================================
    onProgramNameInput(value: string): void {
        this.programName.set(value);
    }

    onProgramDescriptionInput(value: string): void {
        this.programDescription.set(value);
    }

    onTemplateToggle(value: boolean): void {
        this.isTemplate.set(value);
    }

    togglePhase(uid: string): void {
        this.phases.update(phases =>
            phases.map(phase => (phase.uid === uid ? { ...phase, expanded: !phase.expanded } : phase))
        );
    }

    addPhase(): void {
        const phaseUid = this.newUid();
        const routineUid = this.newUid();
        this.phases.update(phases => [
            ...phases,
            {
                uid: phaseUid,
                name: `Stage ${phases.length + 1}`,
                expanded: true,
                routines: [
                    {
                        uid: routineUid,
                        name: 'Day 1',
                        dayNumber: 1,
                        exercises: []
                    }
                ]
            }
        ]);
        this.focusNode(phaseUid);
    }

    removePhase(uid: string): void {
        this.phases.update(phases => phases.filter(phase => phase.uid !== uid));
    }

    movePhase(uid: string, delta: -1 | 1): void {
        this.phases.update(phases => this.moveByUid(phases, uid, delta));
    }

    updatePhaseName(uid: string, name: string): void {
        this.phases.update(phases =>
            phases.map(phase => (phase.uid === uid ? { ...phase, name } : phase))
        );
    }

    // ==========================================================================
    // BLOCK 4: Routine ("Day") Mutations
    // ==========================================================================
    addRoutine(phaseUid: string): void {
        const routineUid = this.newUid();
        this.phases.update(phases =>
            phases.map(phase => {
                if (phase.uid !== phaseUid) return phase;
                const dayNumber = phase.routines.length + 1;
                return {
                    ...phase,
                    expanded: true,
                    routines: [
                        ...phase.routines,
                        {
                            uid: routineUid,
                            name: `Day ${dayNumber}`,
                            dayNumber,
                            exercises: []
                        }
                    ]
                };
            })
        );
        this.focusNode(routineUid);
    }

    removeRoutine(phaseUid: string, routineUid: string): void {
        this.phases.update(phases =>
            phases.map(phase =>
                phase.uid === phaseUid
                    ? { ...phase, routines: phase.routines.filter(routine => routine.uid !== routineUid) }
                    : phase
            )
        );
    }

    moveRoutine(phaseUid: string, routineUid: string, delta: -1 | 1): void {
        this.phases.update(phases =>
            phases.map(phase =>
                phase.uid === phaseUid
                    ? { ...phase, routines: this.moveByUid(phase.routines, routineUid, delta) }
                    : phase
            )
        );
    }

    updateRoutineName(phaseUid: string, routineUid: string, name: string): void {
        this.updateRoutine(phaseUid, routineUid, routine => ({ ...routine, name }));
    }

    updateRoutineDay(phaseUid: string, routineUid: string, rawValue: string): void {
        const parsed = Number(rawValue);
        const dayNumber = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : 1;
        this.updateRoutine(phaseUid, routineUid, routine => ({ ...routine, dayNumber }));
    }

    routineSets(routine: RoutineDraft): number {
        return routine.exercises.reduce((sum, exercise) => sum + exercise.targetSets, 0);
    }

    // ==========================================================================
    // BLOCK 5: Exercise Mutations
    // ==========================================================================
    addExercise(phaseUid: string, routineUid: string): void {
        const exerciseUid = this.newUid();
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: [
                ...routine.exercises,
                {
                    uid: exerciseUid,
                    name: '',
                    targetSets: 3,
                    targetReps: 10
                }
            ]
        }));
        this.focusNode(exerciseUid);
    }

    addQuickExercise(phaseUid: string, routineUid: string, item: CatalogExercise): void {
        const exerciseUid = this.newUid();
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: [
                ...routine.exercises,
                {
                    uid: exerciseUid,
                    name: item.name,
                    targetSets: item.defaultSets,
                    targetReps: item.defaultReps
                }
            ]
        }));
        this.focusNode(exerciseUid);
    }

    duplicateExercise(phaseUid: string, routineUid: string, exerciseUid: string): void {
        const copyUid = this.newUid();
        this.updateRoutine(phaseUid, routineUid, routine => {
            const index = routine.exercises.findIndex(exercise => exercise.uid === exerciseUid);
            if (index < 0) return routine;
            const source = routine.exercises[index];
            const copy: ExerciseDraft = {
                uid: copyUid,
                name: source.name,
                targetSets: source.targetSets,
                targetReps: source.targetReps
            };
            const exercises = [...routine.exercises];
            exercises.splice(index + 1, 0, copy);
            return { ...routine, exercises };
        });
        this.focusNode(copyUid);
    }

    removeExercise(phaseUid: string, routineUid: string, exerciseUid: string): void {
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: routine.exercises.filter(exercise => exercise.uid !== exerciseUid)
        }));
    }

    moveExercise(phaseUid: string, routineUid: string, exerciseUid: string, delta: -1 | 1): void {
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: this.moveByUid(routine.exercises, exerciseUid, delta)
        }));
    }

    updateExerciseName(phaseUid: string, routineUid: string, exerciseUid: string, name: string): void {
        this.updateExercise(phaseUid, routineUid, exerciseUid, exercise => ({ ...exercise, name }));
    }

    updateExerciseNumber(
        phaseUid: string,
        routineUid: string,
        exerciseUid: string,
        field: 'targetSets' | 'targetReps',
        rawValue: string
    ): void {
        const parsed = Number(rawValue);
        const value = Number.isFinite(parsed) ? Math.max(1, Math.floor(parsed)) : 1;
        this.updateExercise(phaseUid, routineUid, exerciseUid, exercise => ({ ...exercise, [field]: value }));
    }

    adjustExercise(
        phaseUid: string,
        routineUid: string,
        exerciseUid: string,
        field: 'targetSets' | 'targetReps',
        delta: number
    ): void {
        this.updateExercise(phaseUid, routineUid, exerciseUid, exercise => ({
            ...exercise,
            [field]: Math.max(1, exercise[field] + delta)
        }));
    }

    // ==========================================================================
    // BLOCK 6: Exercise Picker
    // ==========================================================================
    openPickerForNew(phaseUid: string, routineUid: string): void {
        this.pickerTarget.set({ phaseUid, routineUid });
        this.pickerQuery.set('');
    }

    openPickerForExercise(phaseUid: string, routineUid: string, exerciseUid: string): void {
        this.pickerTarget.set({ phaseUid, routineUid, exerciseUid });
        this.pickerQuery.set('');
    }

    closePicker(): void {
        this.pickerTarget.set(null);
        this.pickerQuery.set('');
    }

    pickerOpenFor(phaseUid: string, routineUid: string): boolean {
        const target = this.pickerTarget();
        return !!target && target.phaseUid === phaseUid && target.routineUid === routineUid;
    }

    pickerIsReplace(): boolean {
        return !!this.pickerTarget()?.exerciseUid;
    }

    onPickerQueryInput(value: string): void {
        this.pickerQuery.set(value);
    }

    chooseCatalogExercise(item: CatalogExercise): void {
        const target = this.pickerTarget();
        if (!target) return;

        if (target.exerciseUid) {
            this.updateExercise(target.phaseUid, target.routineUid, target.exerciseUid, exercise => ({
                ...exercise,
                name: item.name,
                targetSets: item.defaultSets,
                targetReps: item.defaultReps
            }));
        } else {
            this.addQuickExercise(target.phaseUid, target.routineUid, item);
        }

        this.closePicker();
    }

    addCustomFromPicker(): void {
        const target = this.pickerTarget();
        if (!target) return;
        this.closePicker();
        this.addExercise(target.phaseUid, target.routineUid);
    }

    // ==========================================================================
    // BLOCK 7: Payload, Validation & Persistence
    // ==========================================================================
    private buildPayload(): ProgramRequest {
        return {
            name: this.programName().trim(),
            description: this.programDescription().trim() || null,
            isTemplate: this.isTemplate(),
            phases: this.phases().map((phase, phaseIndex) => ({
                id: phase.id,
                name: phase.name.trim(),
                phaseOrder: phaseIndex + 1,
                routines: phase.routines.map(routine => ({
                    id: routine.id,
                    name: routine.name.trim(),
                    dayNumber: routine.dayNumber,
                    routineExercises: routine.exercises.map((exercise, exerciseIndex) => ({
                        id: exercise.id,
                        name: exercise.name.trim(),
                        targetSets: exercise.targetSets,
                        targetReps: exercise.targetReps,
                        exerciseOrder: exerciseIndex
                    }))
                }))
            }))
        };
    }

    saveProgram(): void {
        if (!this.isValid() || this.isSaving()) return;

        this.isSaving.set(true);
        this.saveError.set(null);
        this.successMessage.set(null);

        const payload = this.buildPayload();
        const existingId = this.programId();

        const request$ = existingId
            ? this.programService.updateProgram(existingId, payload)
            : this.programService.createProgram(payload);

        request$.pipe(finalize(() => this.isSaving.set(false))).subscribe({
            next: response => {
                const saved = response.data;
                this.hydrateFromResponse(saved);
                this.successMessage.set(
                    existingId ? 'Program updated successfully.' : 'Program created successfully.'
                );

                if (!existingId) {
                    this.router.navigate(['/programs/builder', saved.id], { replaceUrl: true });
                }
            },
            error: (error: HttpErrorResponse) => {
                this.saveError.set(
                    error.error?.message ?? 'Failed to save this program.'
                );
            }
        });
    }

    goToTemplates(): void {
        this.router.navigate(['/programs/templates']);
    }

    // ==========================================================================
    // BLOCK 8: Immutable Helpers
    // ==========================================================================
    private updateRoutine(
        phaseUid: string,
        routineUid: string,
        updater: (routine: RoutineDraft) => RoutineDraft
    ): void {
        this.phases.update(phases =>
            phases.map(phase => {
                if (phase.uid !== phaseUid) return phase;
                return {
                    ...phase,
                    routines: phase.routines.map(routine =>
                        routine.uid === routineUid ? updater(routine) : routine
                    )
                };
            })
        );
    }

    private updateExercise(
        phaseUid: string,
        routineUid: string,
        exerciseUid: string,
        updater: (exercise: ExerciseDraft) => ExerciseDraft
    ): void {
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: routine.exercises.map(exercise =>
                exercise.uid === exerciseUid ? updater(exercise) : exercise
            )
        }));
    }

    private moveByUid<T extends { uid: string }>(items: T[], uid: string, delta: -1 | 1): T[] {
        const index = items.findIndex(item => item.uid === uid);
        const target = index + delta;
        if (index < 0 || target < 0 || target >= items.length) {
            return items;
        }
        const copy = [...items];
        const [moved] = copy.splice(index, 1);
        copy.splice(target, 0, moved);
        return copy;
    }

    // Scroll a freshly added node into view and focus its first input.
    private focusNode(uid: string): void {
        if (typeof document === 'undefined') return;
        setTimeout(() => {
            const el = document.querySelector<HTMLElement>(`[data-focus-uid="${uid}"]`);
            if (!el) return;
            el.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            el.focus?.();
        }, 0);
    }

    private newUid(): string {
        const cryptoRef = globalThis.crypto as Crypto | undefined;
        if (cryptoRef && typeof cryptoRef.randomUUID === 'function') {
            return cryptoRef.randomUUID();
        }
        return `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
}
