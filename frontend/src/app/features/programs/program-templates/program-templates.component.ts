import { CommonModule } from '@angular/common';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';

import { ProgramService } from '../../../core/services/program.service';
import {
    DayOfWeekName,
    ProgramResponse,
    RoutineResponse
} from '../../../core/models/program.model';
import { IconComponent } from '../../../shared/ui/icon/icon.component';
import { NeuButtonComponent } from '../../../shared/ui/neu-button/neu-button.component';

interface DayOption {
    value: DayOfWeekName;
    short: string;
}

@Component({
    selector: 'app-program-templates',
    standalone: true,
    imports: [CommonModule, IconComponent, NeuButtonComponent],
    templateUrl: './program-templates.component.html',
    styleUrls: ['./program-templates.component.scss']
})
export class ProgramTemplatesComponent implements OnInit {
    private readonly programService = inject(ProgramService);
    private readonly router = inject(Router);

    // --- Catalog state ---
    templates = signal<ProgramResponse[]>([]);
    isLoading = signal<boolean>(true);
    errorMessage = signal<string | null>(null);
    successMessage = signal<string | null>(null);
    searchQuery = signal<string>('');
    expandedTemplateId = signal<string | null>(null);

    // --- Pagination state ---
    currentPage = signal<number>(0);
    pageSize = signal<number>(6);
    totalElements = signal<number>(0);
    totalPages = signal<number>(0);

    rangeStart = computed(() =>
        this.totalElements() === 0 ? 0 : this.currentPage() * this.pageSize() + 1
    );
    rangeEnd = computed(() =>
        Math.min((this.currentPage() + 1) * this.pageSize(), this.totalElements())
    );

    filteredTemplates = computed(() => {
        const query = this.searchQuery().trim().toLowerCase();
        if (!query) return this.templates();
        return this.templates().filter(template =>
            template.name.toLowerCase().includes(query) ||
            (template.description ?? '').toLowerCase().includes(query)
        );
    });

    // --- Clone + schedule flow ---
    cloningTemplateId = signal<string | null>(null);
    scheduleTarget = signal<ProgramResponse | null>(null);
    scheduleDate = signal<string>(this.toDateInputValue(new Date()));
    selectedDays = signal<DayOfWeekName[]>(['MONDAY', 'WEDNESDAY', 'FRIDAY']);
    isGenerating = signal<boolean>(false);

    readonly dayOptions: readonly DayOption[] = [
        { value: 'MONDAY', short: 'Mon' },
        { value: 'TUESDAY', short: 'Tue' },
        { value: 'WEDNESDAY', short: 'Wed' },
        { value: 'THURSDAY', short: 'Thu' },
        { value: 'FRIDAY', short: 'Fri' },
        { value: 'SATURDAY', short: 'Sat' },
        { value: 'SUNDAY', short: 'Sun' }
    ];

    readonly todayValue = this.toDateInputValue(new Date());

    ngOnInit(): void {
        this.loadTemplates(0);
    }

    @HostListener('window:keydown.escape')
    onEscape(): void {
        if (this.scheduleTarget()) {
            this.closeSchedule();
        }
    }

    loadTemplates(pageIndex: number): void {
        this.isLoading.set(true);
        this.errorMessage.set(null);

        this.programService
            .getTemplates(pageIndex, this.pageSize(), 'name,asc')
            .pipe(finalize(() => this.isLoading.set(false)))
            .subscribe({
                next: response => {
                    const page = response.data;

                    // An emptied page (e.g. data change) falls back to the previous one.
                    if (page.content.length === 0 && pageIndex > 0) {
                        this.loadTemplates(pageIndex - 1);
                        return;
                    }

                    this.templates.set(page.content);
                    this.currentPage.set(page.number);
                    this.totalElements.set(page.totalElements);
                    this.totalPages.set(page.totalPages);
                },
                error: (error: HttpErrorResponse) => {
                    this.errorMessage.set(
                        error.error?.message ?? 'Failed to load the master template catalog.'
                    );
                }
            });
    }

    onSearchInput(value: string): void {
        this.searchQuery.set(value);
    }

    clearSearch(): void {
        this.searchQuery.set('');
    }

    toggleDetails(template: ProgramResponse): void {
        this.expandedTemplateId.update(current =>
            current === template.id ? null : template.id
        );
    }

    phaseCount(template: ProgramResponse): number {
        return template.phases?.length ?? 0;
    }

    routineCount(template: ProgramResponse): number {
        return (template.phases ?? []).reduce(
            (total, phase) => total + (phase.routines?.length ?? 0),
            0
        );
    }

    exerciseCount(template: ProgramResponse): number {
        return (template.phases ?? []).reduce(
            (total, phase) =>
                total +
                (phase.routines ?? []).reduce(
                    (routineTotal, routine) =>
                        routineTotal + (routine.routineExercises?.length ?? 0),
                    0
                ),
            0
        );
    }

    sortedRoutines(routines: RoutineResponse[] | undefined): RoutineResponse[] {
        return [...(routines ?? [])].sort((a, b) => a.dayNumber - b.dayNumber);
    }

    useTemplate(template: ProgramResponse): void {
        if (this.cloningTemplateId() !== null) return;

        this.cloningTemplateId.set(template.id);
        this.errorMessage.set(null);
        this.successMessage.set(null);

        this.programService
            .cloneTemplate(template.id)
            .pipe(finalize(() => this.cloningTemplateId.set(null)))
            .subscribe({
                next: response => {
                    const cloned = response.data;
                    this.successMessage.set(`"${cloned.name}" was cloned to your programs.`);
                    this.openSchedule(cloned);
                },
                error: (error: HttpErrorResponse) => {
                    this.errorMessage.set(
                        error.error?.message ?? 'Failed to clone the selected template.'
                    );
                }
            });
    }

    openSchedule(program: ProgramResponse): void {
        this.scheduleTarget.set(program);
        this.scheduleDate.set(this.toDateInputValue(new Date(Date.now() + 86_400_000)));
        this.selectedDays.set(['MONDAY', 'WEDNESDAY', 'FRIDAY']);
    }

    closeSchedule(): void {
        if (this.isGenerating()) return;
        this.scheduleTarget.set(null);
    }

    onScheduleDateInput(value: string): void {
        this.scheduleDate.set(value);
    }

    isDaySelected(day: DayOfWeekName): boolean {
        return this.selectedDays().includes(day);
    }

    toggleDay(day: DayOfWeekName): void {
        this.selectedDays.update(days => {
            if (days.includes(day)) {
                return days.filter(current => current !== day);
            }
            return [...days, day];
        });
    }

    get canGenerate(): boolean {
        return (
            !!this.scheduleTarget() &&
            this.scheduleDate().length > 0 &&
            this.selectedDays().length > 0 &&
            !this.isGenerating()
        );
    }

    generateCalendar(): void {
        const target = this.scheduleTarget();
        if (!target || !this.canGenerate) return;

        this.isGenerating.set(true);
        this.errorMessage.set(null);

        this.programService
            .generateWorkouts(target.id, {
                startDate: this.scheduleDate(),
                preferredDays: this.selectedDays()
            })
            .pipe(finalize(() => this.isGenerating.set(false)))
            .subscribe({
                next: () => {
                    this.scheduleTarget.set(null);
                    this.successMessage.set(
                        `Calendar generated from "${target.name}". Opening your training log…`
                    );
                    this.router.navigate(['/workouts']);
                },
                error: (error: HttpErrorResponse) => {
                    this.errorMessage.set(
                        error.error?.message ?? 'Workout generation failed. Check the schedule and retry.'
                    );
                }
            });
    }

    createBlueprint(): void {
        this.router.navigate(['/programs/builder']);
    }

    goToNextPage(): void {
        if (this.currentPage() < this.totalPages() - 1) {
            this.loadTemplates(this.currentPage() + 1);
        }
    }

    goToPreviousPage(): void {
        if (this.currentPage() > 0) {
            this.loadTemplates(this.currentPage() - 1);
        }
    }

    private toDateInputValue(date: Date): string {
        const year = date.getFullYear();
        const month = `${date.getMonth() + 1}`.padStart(2, '0');
        const day = `${date.getDate()}`.padStart(2, '0');
        return `${year}-${month}-${day}`;
    }
}
