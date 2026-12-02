import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';
import { CatalogExercise, MuscleGroup } from '../models/exercise-catalog.model';

// ==========================================================================
// BLOCK 1: Service Setup & Reactive State Signals
// ==========================================================================
@Injectable({
    providedIn: 'root',
})
export class ExerciseCatalogService {
    private readonly http = inject(HttpClient);
    private readonly baseUrl = `${environment.apiUrl}/exercises/catalog`;

    private readonly _exercises = signal<readonly CatalogExercise[]>([]);
    private readonly _loaded = signal<boolean>(false);
    private readonly _loading = signal<boolean>(false);
    private readonly _error = signal<string | null>(null);

    private inFlightRequest$: Observable<readonly CatalogExercise[]> | null = null;

    public readonly exercises = this._exercises.asReadonly();
    public readonly loading = this._loading.asReadonly();
    public readonly error = this._error.asReadonly();
    public readonly isLoaded = this._loaded.asReadonly();

    public readonly muscleGroups = computed<readonly MuscleGroup[]>(() => {
        const groups = new Set<MuscleGroup>(this._exercises().map((ex) => ex.muscleGroup));
        return Array.from(groups);
    });

    // ==========================================================================
    // BLOCK 2: Cached Catalog Fetcher
    // ==========================================================================
    public loadCatalog(forceRefresh = false): Observable<readonly CatalogExercise[]> {
        if (this._loaded() && !forceRefresh) {
            return of(this._exercises());
        }

        if (this.inFlightRequest$ && !forceRefresh) {
            return this.inFlightRequest$;
        }

        this._loading.set(true);
        this._error.set(null);

        const request$ = this.http.get<ApiResponse<CatalogExercise[]>>(this.baseUrl).pipe(
            map((response) => response.data ?? []),
            tap((items) => {
                this._exercises.set(items);
                this._loaded.set(true);
            }),
            catchError((err) => {
                const message = err?.error?.message ?? 'Failed to load exercise catalog.';
                this._error.set(message);
                return throwError(() => err);
            }),
            finalize(() => {
                this._loading.set(false);
                this.inFlightRequest$ = null;
            }),
            shareReplay(1)
        );

        this.inFlightRequest$ = request$;
        return request$;
    }

    // ==========================================================================
    // BLOCK 3: Filtering & Cache Management
    // ==========================================================================
    public getByMuscleGroup(muscleGroup?: MuscleGroup | 'All'): readonly CatalogExercise[] {
        const all = this._exercises();
        if (!muscleGroup || muscleGroup === 'All') {
            return all;
        }
        return all.filter((exercise) => exercise.muscleGroup === muscleGroup);
    }

    public fetchByMuscleGroupFromApi(muscleGroup: MuscleGroup): Observable<CatalogExercise[]> {
        const params = new HttpParams().set('muscleGroup', muscleGroup);
        return this.http
            .get<ApiResponse<CatalogExercise[]>>(this.baseUrl, { params })
            .pipe(map((response) => response.data ?? []));
    }

    public clearCache(): void {
        this._exercises.set([]);
        this._loaded.set(false);
        this._error.set(null);
    }
}