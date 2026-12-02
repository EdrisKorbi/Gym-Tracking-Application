import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, tap, throwError } from 'rxjs';
import {
    ExecutionExerciseBlock,
    ExecutionSetRow,
} from '../models/workout-execution.model';
import {
    ExerciseRequest,
    WorkoutRequest,
    WorkoutResponse,
    WorkoutStatus,
} from '../models/workout.model';
import { WorkoutService } from './workout.service';

// ==========================================================================
// BLOCK 1: Execution Service & Reactive Session Signals
// ==========================================================================
@Injectable({
    providedIn: 'root',
})
export class WorkoutExecutionService {
    private readonly workoutService = inject(WorkoutService);

    private readonly _workoutMeta = signal<{
        id: string;
        name: string;
        date: string;
        routineId: string | null;
        phaseId: string | null;
        status: WorkoutStatus;
    } | null>(null);

    private readonly _blocks = signal<ExecutionExerciseBlock[]>([]);
    private readonly _activeExerciseIndex = signal<number>(0);
    private readonly _restSecondsRemaining = signal<number>(0);
    private readonly _isRestRunning = signal<boolean>(false);
    private readonly _loading = signal<boolean>(false);
    private readonly _saving = signal<boolean>(false);
    private readonly _error = signal<string | null>(null);

    private timerIntervalId: ReturnType<typeof setInterval> | null = null;

    public readonly workoutMeta = this._workoutMeta.asReadonly();
    public readonly blocks = this._blocks.asReadonly();
    public readonly activeExerciseIndex = this._activeExerciseIndex.asReadonly();
    public readonly restSecondsRemaining = this._restSecondsRemaining.asReadonly();
    public readonly isRestRunning = this._isRestRunning.asReadonly();
    public readonly loading = this._loading.asReadonly();
    public readonly saving = this._saving.asReadonly();
    public readonly error = this._error.asReadonly();

    // ==========================================================================
    // BLOCK 2: Computed Live Telemetry & Active Movement
    // ==========================================================================
    public readonly activeExercise = computed<ExecutionExerciseBlock | null>(() => {
        const list = this._blocks();
        const idx = this._activeExerciseIndex();
        return list[idx] ?? null;
    });

    public readonly completedSetsCount = computed<number>(() =>
        this._blocks().reduce(
            (total, block) => total + block.sets.filter((s) => s.completed).length,
            0
        )
    );

    public readonly totalSetsCount = computed<number>(() =>
        this._blocks().reduce((total, block) => total + block.sets.length, 0)
    );

    public readonly completedVolume = computed<number>(() =>
        this._blocks().reduce((totalVolume, block) => {
            const blockVolume = block.sets.reduce((setSum, set) => {
                if (!set.completed) {
                    return setSum;
                }
                const weight = set.actualWeight ?? set.ghostWeight;
                const reps = set.actualReps ?? set.ghostReps;
                return setSum + Math.max(0, weight) * Math.max(0, reps);
            }, 0);
            return totalVolume + blockVolume;
        }, 0)
    );

    // ==========================================================================
    // BLOCK 3: Session Load & Hydration
    // ==========================================================================
    public loadSession(workoutId: string): Observable<ExecutionExerciseBlock[]> {
        this.stopRestTimer();
        this._loading.set(true);
        this._error.set(null);

        return this.workoutService.getWorkoutById(workoutId).pipe(
            map((res) => res.data),
            tap((workout: WorkoutResponse | undefined) => {
                if (!workout) {
                    throw new Error('Workout session payload was empty.');
                }

                this._workoutMeta.set({
                    id: workout.id,
                    name: workout.name,
                    date: workout.date,
                    routineId: workout.routineId,
                    phaseId: workout.phaseId,
                    status: workout.status,
                });

                const ordered = [...(workout.exercises ?? [])].sort(
                    (a, b) => a.exerciseOrder - b.exerciseOrder
                );

                const hydrated: ExecutionExerciseBlock[] = ordered.map((ex, idx) => {
                    const setCount = Math.max(1, ex.sets);
                    const sets: ExecutionSetRow[] = Array.from({ length: setCount }, (_, sIdx) => ({
                        setNumber: sIdx + 1,
                        ghostWeight: ex.weight,
                        ghostReps: ex.reps,
                        actualWeight: null,
                        actualReps: null,
                        completed: false,
                    }));

                    return {
                        id: ex.id,
                        name: ex.name,
                        targetSets: ex.sets,
                        targetReps: ex.reps,
                        targetWeight: ex.weight,
                        exerciseOrder: ex.exerciseOrder ?? idx + 1,
                        sets,
                    };
                });

                this._blocks.set(hydrated);
                this._activeExerciseIndex.set(0);
            }),
            map(() => this._blocks()),
            catchError((err) => {
                const msg = err?.error?.message ?? err?.message ?? 'Failed to load workout session.';
                this._error.set(msg);
                return throwError(() => err);
            }),
            finalize(() => this._loading.set(false))
        );
    }

    // ==========================================================================
    // BLOCK 4: Set Mutations & Rest Timer Controls
    // ==========================================================================
    public selectExerciseIndex(index: number): void {
        if (index >= 0 && index < this._blocks().length) {
            this._activeExerciseIndex.set(index);
        }
    }

    public updateSetValues(
        exerciseId: string,
        setNumber: number,
        patch: { actualWeight?: number | null; actualReps?: number | null }
    ): void {
        this._blocks.update((blocks) =>
            blocks.map((block) => {
                if (block.id !== exerciseId) {
                    return block;
                }
                return {
                    ...block,
                    sets: block.sets.map((set) =>
                        set.setNumber === setNumber
                            ? {
                                ...set,
                                actualWeight:
                                    patch.actualWeight !== undefined ? patch.actualWeight : set.actualWeight,
                                actualReps: patch.actualReps !== undefined ? patch.actualReps : set.actualReps,
                            }
                            : set
                    ),
                };
            })
        );
    }

    public toggleSetCompleted(
        exerciseId: string,
        setNumber: number,
        defaultRestSeconds = 90
    ): void {
        let justCompleted = false;

        this._blocks.update((blocks) =>
            blocks.map((block) => {
                if (block.id !== exerciseId) {
                    return block;
                }
                return {
                    ...block,
                    sets: block.sets.map((set) => {
                        if (set.setNumber !== setNumber) {
                            return set;
                        }
                        const nextCompleted = !set.completed;
                        if (nextCompleted) {
                            justCompleted = true;
                        }
                        return {
                            ...set,
                            completed: nextCompleted,
                            actualWeight: nextCompleted ? (set.actualWeight ?? set.ghostWeight) : set.actualWeight,
                            actualReps: nextCompleted ? (set.actualReps ?? set.ghostReps) : set.actualReps,
                        };
                    }),
                };
            })
        );

        if (justCompleted && defaultRestSeconds > 0) {
            this.startRestTimer(defaultRestSeconds);
        }
    }

    public startRestTimer(seconds: number): void {
        this.stopRestTimer();
        const clamped = Math.max(0, Math.floor(seconds));
        this._restSecondsRemaining.set(clamped);

        if (clamped <= 0) {
            this._isRestRunning.set(false);
            return;
        }

        this._isRestRunning.set(true);
        this.timerIntervalId = setInterval(() => {
            const current = this._restSecondsRemaining();
            if (current <= 1) {
                this._restSecondsRemaining.set(0);
                this.stopRestTimer();
            } else {
                this._restSecondsRemaining.set(current - 1);
            }
        }, 1000);
    }

    public adjustRestTimer(deltaSeconds: number): void {
        const next = Math.max(0, this._restSecondsRemaining() + deltaSeconds);
        this._restSecondsRemaining.set(next);
        if (next === 0) {
            this.stopRestTimer();
        }
    }

    public stopRestTimer(): void {
        if (this.timerIntervalId !== null) {
            clearInterval(this.timerIntervalId);
            this.timerIntervalId = null;
        }
        this._isRestRunning.set(false);
    }

    // ==========================================================================
    // BLOCK 5: Persist Session Progress / Completion
    // ==========================================================================
    public saveSession(status: WorkoutStatus): Observable<WorkoutResponse> {
        const meta = this._workoutMeta();
        if (!meta) {
            return throwError(() => new Error('No active workout session loaded.'));
        }

        this.stopRestTimer();
        this._saving.set(true);
        this._error.set(null);

        const exercisePayloads: ExerciseRequest[] = this._blocks().map((block, idx) => {
            const completedSets = block.sets.filter((s) => s.completed);
            const referenceSets = completedSets.length > 0 ? completedSets : block.sets;

            const avgWeight =
                referenceSets.reduce((sum, s) => sum + (s.actualWeight ?? s.ghostWeight), 0) /
                Math.max(1, referenceSets.length);

            const avgReps = Math.round(
                referenceSets.reduce((sum, s) => sum + (s.actualReps ?? s.ghostReps), 0) /
                Math.max(1, referenceSets.length)
            );

            return {
                id: block.id,
                name: block.name,
                sets: completedSets.length > 0 ? completedSets.length : block.targetSets,
                reps: avgReps > 0 ? avgReps : block.targetReps,
                weight: Number(avgWeight.toFixed(2)),
                exerciseOrder: block.exerciseOrder ?? idx + 1,
            };
        });

        const requestBody: WorkoutRequest = {
            name: meta.name,
            date: meta.date,
            routineId: meta.routineId,
            phaseId: meta.phaseId,
            status,
            exercises: exercisePayloads,
        };

        return this.workoutService.updateWorkout(meta.id, requestBody).pipe(
            map((res) => res.data),
            tap((updated) => {
                if (updated) {
                    this._workoutMeta.set({
                        id: updated.id,
                        name: updated.name,
                        date: updated.date,
                        routineId: updated.routineId,
                        phaseId: updated.phaseId,
                        status: updated.status,
                    });
                }
            }),
            catchError((err) => {
                const msg = err?.error?.message ?? 'Failed to save workout session.';
                this._error.set(msg);
                return throwError(() => err);
            }),
            finalize(() => this._saving.set(false))
        );
    }
}