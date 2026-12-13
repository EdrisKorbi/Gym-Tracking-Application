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
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { NeuButtonComponent } from '../../../shared/ui/neu-button/neu-button.component';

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

@Component({
    selector: 'app-program-builder',
    standalone: true,
    imports: [CommonModule, RouterModule, IconComponent, NeuButtonComponent],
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

    // --- Derived state ---
    readonly isEditMode = computed(() => this.programId() !== null);
    readonly canPublishTemplate = computed(() => this.authService.currentUser()?.role === 'ADMIN');

    readonly catalogNames = computed(() =>
        this.catalogService.exercises().map(exercise => exercise.name)
    );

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
            errors.push('Add at least one phase.');
        }

        this.phases().forEach((phase, phaseIndex) => {
            const phaseLabel = `Phase ${phaseIndex + 1}`;
            if (!phase.name.trim()) {
                errors.push(`${phaseLabel}: name is required.`);
            }
            if (phase.routines.length === 0) {
                errors.push(`${phaseLabel}: add at least one routine.`);
            }

            phase.routines.forEach((routine, routineIndex) => {
                const routineLabel = `${phaseLabel} · Routine ${routineIndex + 1}`;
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
                        errors.push(`${exerciseLabel}: target sets must be at least 1.`);
                    }
                    if (exercise.targetReps < 1) {
                        errors.push(`${exerciseLabel}: target reps must be at least 1.`);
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
                        error.error?.message ?? 'Failed to load this program blueprint.'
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
    }

    private createDefaultPhases(): PhaseDraft[] {
        return [
            {
                uid: this.newUid(),
                name: 'Phase 1',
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
        this.phases.update(phases => [
            ...phases,
            {
                uid: this.newUid(),
                name: `Phase ${phases.length + 1}`,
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
        ]);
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
    // BLOCK 4: Routine Mutations
    // ==========================================================================
    addRoutine(phaseUid: string): void {
        this.phases.update(phases =>
            phases.map(phase => {
                if (phase.uid !== phaseUid) return phase;
                const dayNumber = phase.routines.length + 1;
                return {
                    ...phase,
                    routines: [
                        ...phase.routines,
                        {
                            uid: this.newUid(),
                            name: `Day ${dayNumber}`,
                            dayNumber,
                            exercises: []
                        }
                    ]
                };
            })
        );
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

    // ==========================================================================
    // BLOCK 5: Exercise Mutations
    // ==========================================================================
    addExercise(phaseUid: string, routineUid: string): void {
        this.updateRoutine(phaseUid, routineUid, routine => ({
            ...routine,
            exercises: [
                ...routine.exercises,
                {
                    uid: this.newUid(),
                    name: '',
                    targetSets: 3,
                    targetReps: 10
                }
            ]
        }));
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

    applyCatalogExercise(phaseUid: string, routineUid: string, exerciseUid: string, name: string): void {
        const catalogItem = this.catalogService.exercises().find(item => item.name === name);
        this.updateExercise(phaseUid, routineUid, exerciseUid, exercise => ({
            ...exercise,
            name,
            targetSets: catalogItem?.defaultSets ?? exercise.targetSets,
            targetReps: catalogItem?.defaultReps ?? exercise.targetReps
        }));
    }

    // ==========================================================================
    // BLOCK 6: Payload, Validation & Persistence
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
                    error.error?.message ?? 'Failed to save the program blueprint.'
                );
            }
        });
    }

    goToTemplates(): void {
        this.router.navigate(['/programs/templates']);
    }

    // ==========================================================================
    // BLOCK 7: Immutable Helpers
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

    private newUid(): string {
        const cryptoRef = globalThis.crypto as Crypto | undefined;
        if (cryptoRef && typeof cryptoRef.randomUUID === 'function') {
            return cryptoRef.randomUUID();
        }
        return `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
}
